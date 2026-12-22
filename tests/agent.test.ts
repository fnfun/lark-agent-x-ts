import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { create, toBinary } from '@bufbuild/protobuf';
import { type AgentBackend, ClaudeCodeBackend, uuid5 } from '../src/agent/backend.js';
import { AgentDispatcher, buildXmlMessage, quoteAttr } from '../src/agent/dispatcher.js';
import {
  DOC_MAX_CHARS,
  DOCS_PER_MESSAGE,
  documentLinks,
  linkedDocuments,
} from '../src/agent/documents.js';
import { Docs } from '../src/domains/docs.js';
import { Wiki } from '../src/domains/wiki.js';
import type { LarkMessage } from '../src/proto/decoders.js';
import { larkType } from '../src/proto/registry.js';
import { Storage } from '../src/storage/index.js';
import type { WebSession } from '../src/web.js';

const msg = (over: Partial<LarkMessage> = {}): LarkMessage => ({
  msg_id: 'm1',
  msg_type: 4,
  msg_type_name: 'TEXT',
  from_id: 'u-peer',
  chat_id: 'c1',
  chat_type: 2,
  chat_type_name: 'GROUP',
  scope: 'chat',
  anchor: '',
  at_me: false,
  root_id: '',
  parent_id: '',
  cid: '',
  position: 1,
  create_time: 1_790_000_000,
  content: '月报导出能加个按部门筛选吗',
  content_data: null,
  ...over,
});

const ENV_KEYS = [
  'LARKX_CONTEXT_SCOPE',
  'LARKX_TRIGGER_PREFIX',
  'LARKX_TRIGGER_CHAT_TYPES',
  'LARKX_TRIGGER_GROUP_AT_ONLY',
  'LARKX_TRIGGER_KEYWORDS',
  'LARKX_TRIGGER_EXCLUDE_CHATS',
  'LARKX_TRIGGER_INCLUDE_TAGS',
  'LARKX_HOME',
  'LARKX_ACCOUNT',
];
let saved: Record<string, string | undefined>;
beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  // An account exported in the shell would move the data directory away from LARKX_HOME
  delete process.env.LARKX_ACCOUNT;
});
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

class FakeBackend implements AgentBackend {
  readonly name = 'fake';
  runs: { key: string; prompt: string }[] = [];
  resets: string[] = [];
  release: (() => void) | null = null;
  async run(key: string, prompt: string) {
    this.runs.push({ key, prompt });
    if (this.runs.length === 1) await new Promise<void>((r) => (this.release = r));
    return '';
  }
  async resetSession(key: string) {
    this.resets.push(key);
  }
}

describe('数字人分发', () => {
  test('XML 转义与 quoteattr（对应 xml.sax.saxutils）', () => {
    expect(quoteAttr('a"b')).toBe(`'a"b'`);
    expect(quoteAttr(`a"b'c`)).toBe('"a&quot;b\'c"');
    expect(quoteAttr('x<y>&\n')).toBe('"x&lt;y&gt;&amp;&#10;"');
    const xml = buildXmlMessage({
      ...msg({ at_me: true, content: 'a<b>' }),
      _sender_name: '同事甲',
    });
    expect(xml).toContain('<sender id="u-peer" name="同事甲"/>');
    expect(xml).toContain('<at_me>true</at_me>');
    expect(xml).toContain('<content>a&lt;b&gt;</content>');
    expect(xml).not.toContain('<quote');
  });

  test('回复别人时提示词带上被引用的原文', () => {
    const xml = buildXmlMessage({
      ...msg({ parent_id: 'm0', content: '可以' }),
      _quote: { id: 'm0', sender_id: 'u-me', sender_name: '我', content: '周五前能交 <初稿> 吗' },
    });
    expect(xml).toContain(
      '<quote id="m0" sender_id="u-me" sender_name="我">周五前能交 &lt;初稿&gt; 吗</quote>',
    );
    expect(xml.indexOf('<quote')).toBeLessThan(xml.indexOf('<content>'));
  });

  test('消息里的文档链接：贴进来的链接只在富文本的锚点里（文字里没有），也认文字里的；只认飞书 / Lark 的文档类链接，去重', () => {
    const anchor = (href: string) =>
      toBinary(
        larkType('entities.RichTextElement.AnchorProperty'),
        create(larkType('entities.RichTextElement.AnchorProperty'), { href, content: href }),
      );
    const doc = 'https://example.feishu.cn/docx/AbC123';
    const contentData = {
      richText: {
        elements: {
          dictionary: {
            '1': { tag: 1, property: new Uint8Array() },
            '2': { tag: 6, property: anchor(doc) },
            '3': { tag: 6, property: anchor('https://example.com/docx/Zz9') },
            '4': { tag: 6, property: anchor('https://example.feishu.cn/sheets/Sh1') },
          },
        },
      },
    };
    expect(
      documentLinks('看看这个  还有 https://x.sg.larksuite.com/wiki/Wk1 以及', contentData),
    ).toEqual(['https://x.sg.larksuite.com/wiki/Wk1', doc]);
    expect(documentLinks(`重复 ${doc}`, contentData)).toEqual([doc]);
  });

  test('富文本锚点里的链接全部取出（不只文档类）：按元素顺序、去重，跳过非锚点元素', async () => {
    // Guards the embedder's view of pasted links: the decoded text drops anchors entirely
    const { anchorLinks } = await import('../src/proto/decoders.js');
    const anchor = (href: string) =>
      toBinary(
        larkType('entities.RichTextElement.AnchorProperty'),
        create(larkType('entities.RichTextElement.AnchorProperty'), { href, content: '链接' }),
      );
    const contentData = {
      richText: {
        elements: {
          dictionary: {
            '1': { tag: 1, property: new Uint8Array() },
            '2': { tag: 6, property: anchor('https://example.com/a') },
            '3': { tag: 6, property: anchor('https://example.feishu.cn/docx/AbC123') },
            '4': { tag: 6, property: anchor('https://example.com/a') },
          },
        },
      },
    };
    expect(anchorLinks(contentData)).toEqual([
      'https://example.com/a',
      'https://example.feishu.cn/docx/AbC123',
    ]);
    expect(anchorLinks(null)).toEqual([]);
  });

  test('读链接里的文档：每条消息最多几篇、每篇截断到上限并标出；读不了的跳过', async () => {
    const links = Array.from(
      { length: DOCS_PER_MESSAGE + 1 },
      (_, i) => `https://example.feishu.cn/docx/D${i}`,
    );
    const ref = spyOn(Wiki.prototype, 'ref').mockImplementation(async (url) => ({
      type: 'docx',
      token: String(url).split('/').pop() as string,
    }));
    const read = spyOn(Docs.prototype, 'read').mockImplementation(async (r) => {
      if (r.token === 'D1') throw new Error('没有权限');
      const markdown = r.token === 'D0' ? `# 长文\n${'字'.repeat(DOC_MAX_CHARS)}` : '# 短文';
      return { objToken: r.token, title: r.token, markdown };
    });
    try {
      const docs = await linkedDocuments({} as WebSession, links.join(' '), null);
      expect(docs.map((d) => [d.title, d.truncated, Array.from(d.content).length])).toEqual([
        ['D0', true, DOC_MAX_CHARS],
        ['D2', false, 4],
      ]);
      expect(read).toHaveBeenCalledTimes(DOCS_PER_MESSAGE);
    } finally {
      ref.mockRestore();
      read.mockRestore();
    }
  });

  test('提示词里的文档：放在内容之后，属性与正文转义，截断的标出；没有文档时不加', () => {
    const xml = buildXmlMessage({
      ...msg({ content: '看看' }),
      _docs: [
        {
          url: 'https://example.feishu.cn/docx/A1',
          title: '周报 <草稿>',
          content: 'a<b',
          truncated: true,
        },
      ],
    });
    expect(xml).toContain(
      '<document url="https://example.feishu.cn/docx/A1" title="周报 &lt;草稿&gt;" truncated="true">a&lt;b</document>',
    );
    expect(xml.indexOf('<document')).toBeGreaterThan(xml.indexOf('<content>'));
    expect(buildXmlMessage(msg({ content: '看看' }))).not.toContain('<document');
  });

  test('触发规则：自己发的、前缀、会话类型、排除会话、群里只认 @我', () => {
    process.env.LARKX_TRIGGER_PREFIX = '/run';
    process.env.LARKX_TRIGGER_CHAT_TYPES = 'group,p2p';
    process.env.LARKX_TRIGGER_EXCLUDE_CHATS = '["c9"]';
    process.env.LARKX_TRIGGER_GROUP_AT_ONLY = 'true';
    const d = new AgentDispatcher(new FakeBackend(), async () => {});
    expect(d.shouldHandle(msg({ content: '/run 导出', at_me: true }), 'me')).toBe(true);
    expect(d.shouldHandle(msg({ content: '/run 导出', at_me: true, from_id: 'me' }), 'me')).toBe(
      false,
    );
    expect(d.shouldHandle(msg({ content: '导出', at_me: true }), 'me')).toBe(false);
    expect(d.shouldHandle(msg({ content: '/run 导出' }), 'me')).toBe(false);
    expect(d.shouldHandle(msg({ content: '/run 导出', chat_type: 1 }), 'me')).toBe(true);
    expect(d.shouldHandle(msg({ content: '/run 导出', chat_type: 3, at_me: true }), 'me')).toBe(
      false,
    );
    expect(d.shouldHandle(msg({ content: '/run x', chat_id: 'c9', at_me: true }), 'me')).toBe(
      false,
    );
    expect(d.parseCommand('/run /clear 重新来')).toEqual(['clear', '重新来']);
    expect(d.parseCommand('/stop')).toEqual(['stop', '']);
    expect(d.parseCommand('/stopped')).toEqual([null, null]);
  });

  test('同一会话串行排队；/stop 清空排队，/clear 重置会话', async () => {
    process.env.LARKX_CONTEXT_SCOPE = 'anchor';
    const backend = new FakeBackend();
    const replies: [string, string, string | undefined][] = [];
    const d = new AgentDispatcher(backend, async (c, t, r) => void replies.push([c, t, r]));
    await d.submit(msg({ content: '第一条', anchor: 't1' }), '项目协作群', '同事甲', 'me');
    await d.submit(msg({ content: '第二条', anchor: 't1' }), '项目协作群', '同事甲', 'me');
    await d.submit(msg({ content: '第三条', anchor: 't1' }), '项目协作群', '同事甲', 'me');
    expect(backend.runs).toHaveLength(1);
    expect(backend.runs[0]?.key).toBe('c1:t1');
    expect(backend.runs[0]?.prompt).toContain(
      '要回复就执行: larkx-cli send c1 "<回复内容>" --root t1',
    );
    await d.submit(msg({ content: '/stop', anchor: 't1' }), '', '', 'me');
    expect(replies).toEqual([['c1', '⏹ 已清空 2 条排队消息', 't1']]);
    await d.submit(msg({ content: '/clear' }), '', '', 'me');
    expect(backend.resets).toEqual(['c1:']);
    expect(replies.at(-1)).toEqual(['c1', '✅ 已开启新会话', undefined]);
    backend.release?.();
    await Bun.sleep(10);
    expect(backend.runs).toHaveLength(1);
  });
});

describe('按会话标签筛选', () => {
  test('设了 LARKX_TRIGGER_INCLUDE_TAGS 时只处理标签里的会话；标签还没解析到时都不处理', () => {
    process.env.LARKX_TRIGGER_INCLUDE_TAGS = '客户';
    const d = new AgentDispatcher(new FakeBackend(), async () => undefined);
    expect(d.shouldHandle(msg({ chat_id: 'c1' }), 'me')).toBe(false);
    d.setTagChats(['c1']);
    expect(d.shouldHandle(msg({ chat_id: 'c1' }), 'me')).toBe(true);
    expect(d.shouldHandle(msg({ chat_id: 'c2' }), 'me')).toBe(false);
  });
});

describe('撤回与编辑', () => {
  test('撤回的排队消息不再处理；编辑过的排队消息换成新内容，已处理过的带 <edited> 重新交给 agent', async () => {
    process.env.LARKX_CONTEXT_SCOPE = 'chat';
    const backend = new FakeBackend();
    const d = new AgentDispatcher(backend, async () => undefined);
    await d.submit(msg({ msg_id: 'm1', content: '周会改到几点' }), '项目协作群', '同事甲', 'me');
    await d.submit(msg({ msg_id: 'm2', content: '发错了' }), '项目协作群', '同事甲', 'me');
    await d.submit(
      msg({ msg_id: 'm3', content: '月报导出要按部门' }),
      '项目协作群',
      '同事甲',
      'me',
    );
    expect(d.withdraw('m2')).toBe(1);
    expect(d.withdraw('m2')).toBe(0);
    await d.revise(
      msg({ msg_id: 'm3', content: '月报导出要按部门和月份' }),
      '项目协作群',
      '同事甲',
      'me',
    );
    await d.revise(
      msg({ msg_id: 'm1', content: '周会改到几点（下周）' }),
      '项目协作群',
      '同事甲',
      'me',
    );
    // Messages edited by myself do not trigger
    await d.revise(msg({ msg_id: 'm9', from_id: 'me', content: 'x' }), '', '', 'me');
    backend.release?.();
    await Bun.sleep(20);
    const contents = backend.runs.map((r) => /<content>(.*)<\/content>/.exec(r.prompt)?.[1]);
    expect(contents).toEqual(['周会改到几点', '月报导出要按部门和月份', '周会改到几点（下周）']);
    expect(backend.runs[1]?.prompt).not.toContain('<edited>');
    expect(backend.runs[2]?.prompt).toContain('<edited>true</edited>');
  });
});

describe('表情事件交给数字人', () => {
  test('前缀、群里只认 @我 不拦表情事件，排除的会话照常排除；提示词带 <reaction> 与被加表情的原消息', async () => {
    process.env.LARKX_TRIGGER_PREFIX = '/run';
    process.env.LARKX_TRIGGER_GROUP_AT_ONLY = 'true';
    process.env.LARKX_TRIGGER_EXCLUDE_CHATS = 'c9';
    const backend = new FakeBackend();
    backend.release = () => undefined;
    const d = new AgentDispatcher(backend, async () => undefined);
    const ev = { message_id: 'm1', reaction_type: 'THUMBSUP', user_id: 'u-peer', cancelled: false };
    const quote = { id: 'm1', sender_id: 'me', sender_name: '我', content: '要我现在发布吗？' };
    await d.submitReaction(
      ev,
      msg({ msg_id: 'm1', chat_id: 'c9', from_id: 'me' }),
      quote,
      '',
      '同事甲',
      'me',
    );
    expect(backend.runs).toHaveLength(0);
    await d.submitReaction(
      ev,
      msg({ msg_id: 'm1', from_id: 'me' }),
      quote,
      '项目协作群',
      '同事甲',
      'me',
    );
    await Bun.sleep(10);
    expect(backend.runs).toHaveLength(1);
    const prompt = backend.runs[0]?.prompt ?? '';
    expect(prompt).toContain('<sender id="u-peer" name="同事甲"/>');
    expect(prompt).toContain('<reaction type="THUMBSUP" cancelled="false"/>');
    expect(prompt).toContain(
      '<quote id="m1" sender_id="me" sender_name="我">要我现在发布吗？</quote>',
    );
  });
});

describe('Claude Code 后端', () => {
  let dir: string;
  let st: Storage;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'larkx-agent-'));
    process.env.LARKX_HOME = dir;
    st = new Storage(`sqlite:///${join(dir, 'm.db')}`);
  });
  afterEach(async () => {
    await st.close();
    rmSync(dir, { recursive: true, force: true });
  });

  test('uuid5 与 Python uuid.uuid5(NAMESPACE_URL, …) 一致', () => {
    const NS = '6ba7b811-9dad-11d1-80b4-00c04fd430c8';
    expect(uuid5(NS, 'larkx:7200000000000000001:')).toBe('da879cd2-3ef5-5f06-8442-2e269d217aa0');
    expect(uuid5(NS, 'larkx:global')).toBe('1a18c93e-cc33-5827-8f43-ccb4380898b6');
  });

  test('首次 --session-id 建立，之后 --resume 续上；提示词走 stdin；非零退出不算建立', async () => {
    const log = join(dir, 'calls.log');
    const fake = join(dir, 'fake-claude');
    writeFileSync(
      fake,
      `#!/bin/sh\necho "$@" >> ${log}\ncat >> ${log}\necho >> ${log}\n[ "$FAIL" = 1 ] && exit 3\necho ok\n`,
    );
    chmodSync(fake, 0o755);
    const backend = new ClaudeCodeBackend(st, fake);
    process.env.FAIL = '1';
    expect(await backend.run('c1:', '第一条', 'c1', '')).toBe('');
    expect((await st.sessionGet('c1:'))?.started).toBe(0);
    process.env.FAIL = '';
    expect(await backend.run('c1:', '第二条', 'c1', '')).toBe('ok');
    expect(await backend.run('c1:', '第三条', 'c1', '')).toBe('ok');
    const sid = uuid5('6ba7b811-9dad-11d1-80b4-00c04fd430c8', 'larkx:c1:');
    const calls = readFileSync(log, 'utf8');
    expect(calls).toContain(`--session-id ${sid}\n第一条`);
    expect(calls).toContain(`--session-id ${sid}\n第二条`);
    expect(calls).toContain(`--resume ${sid}\n第三条`);
    expect(await st.sessionGet('c1:')).toMatchObject({ started: 1, msg_count: 2 });
    await backend.resetSession('c1:');
    const fresh = await st.sessionGet('c1:');
    expect(fresh?.started).toBe(0);
    expect(fresh?.agent_session_id).not.toBe(sid);
  });

  test('找不到 claude 命令时返回空串而不是抛错', async () => {
    const backend = new ClaudeCodeBackend(st, join(dir, 'no-such-claude'));
    expect(await backend.run('k', 'x')).toBe('');
  });

  test('旧版 agent_sessions.json 迁移进 session 表并改名留档', async () => {
    writeFileSync(
      join(dir, 'agent_sessions.json'),
      JSON.stringify({ global: { id: 'g', started: true }, 'c1:t1': { id: 's1' } }),
    );
    await new ClaudeCodeBackend(st).migrateJsonSessions();
    expect(await st.sessionGet('global')).toMatchObject({
      chat_id: 'global',
      anchor: '',
      started: 1,
    });
    expect(await st.sessionGet('c1:t1')).toMatchObject({ chat_id: 'c1', anchor: 't1', started: 0 });
    expect(readFileSync(join(dir, 'agent_sessions.json.migrated'), 'utf8')).toContain('global');
  });
});
