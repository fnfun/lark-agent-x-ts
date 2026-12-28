import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import type { LarkAuth } from '../src/auth.js';
import { parse } from '../src/cli/args.js';
import { COMMANDS } from '../src/cli/commands.js';
import { checkCreator } from '../src/cli/doc.js';
import { COMMAND_GROUPS } from '../src/cli/groups.js';
import { PermissionEditor } from '../src/cli/permissions-editor.js';
import { LarkClient } from '../src/client.js';
import { Calendar } from '../src/domains/calendar.js';
import { Tasks } from '../src/domains/task.js';
import {
  decide,
  GROUPS,
  guardMethods,
  isPermission,
  loadRules,
  NotOwnDocument,
  PERMISSIONS,
  type Permission,
  PermissionDenied,
  saveAccountRules,
} from '../src/permissions.js';
import { resolveCmd } from '../src/proto/registry.js';

const ME = '7000000000000000001';
const KEYS = ['LARKX_HOME', 'LARKX_ALLOW', 'LARKX_DENY', 'LARKX_OWN_DOCS_ONLY'];
let saved: Record<string, string | undefined>;
let home: string;

beforeEach(() => {
  saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  home = mkdtempSync(join(tmpdir(), 'larkx-perm-'));
  process.env.LARKX_HOME = home;
  delete process.env.LARKX_ALLOW;
  delete process.env.LARKX_DENY;
});
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(home, { recursive: true, force: true });
});

/**
 * Offline credentials: permissions only use user_id and the credentials path, and create only
 * calls requireValid.
 */
const fakeAuth = (userId = ME) =>
  ({
    userId,
    appKey: 'app',
    region: { locale: 'zh_CN' },
    path: join(home, 'credentials.json'),
    requireValid: async () => {},
  }) as unknown as LarkAuth;

const cmd = (name: string) => COMMANDS.find((c) => c.name === name) as (typeof COMMANDS)[number];
const permissionFor = (name: string, argv: string[]): Permission => {
  const { access } = cmd(name);
  return typeof access === 'string' ? access : access(parse('larkx-cli', cmd(name), argv));
};

describe('权限目录', () => {
  test('每个权限项都对应一个命令，分组名不和命令名重名', () => {
    const names = new Set([...COMMANDS, ...COMMAND_GROUPS].map((c) => c.name));
    for (const p of Object.keys(PERMISSIONS))
      expect(names.has(p.split('.')[0] as string)).toBe(true);
    for (const g of Object.keys(GROUPS)) expect(names.has(g)).toBe(false);
  });

  test('读写混用的命令按参数取到不同的项', () => {
    expect(permissionFor('scheduled', ['c1'])).toBe('scheduled.list');
    expect(permissionFor('scheduled', ['c1', '--cancel', 'm1'])).toBe('scheduled.cancel');
    expect(permissionFor('shortcut', [])).toBe('shortcut.list');
    expect(permissionFor('shortcut', ['c1,c2', '--remove'])).toBe('shortcut.remove');
    expect(permissionFor('auth', ['qr'])).toBe('auth.qr');
    expect(permissionFor('group', ['add', 'c1', 'u1'])).toBe('group.add');
    expect(permissionFor('permissions', [])).toBe('permissions.show');
    expect(permissionFor('send-image', ['c1', 'a.png'])).toBe('send-image');
    expect(permissionFor('tags', [])).toBe('tags.list');
    expect(permissionFor('tags', ['周会', '--add', 'c1'])).toBe('tags.edit');
    expect(permissionFor('tags', ['--create', '周会'])).toBe('tags.edit');
    expect(permissionFor('group', ['requests', 'c1'])).toBe('group.requests');
    expect(permissionFor('group', ['requests', 'c1', '--approve', 'u1'])).toBe('group.approve');
  });

  test('命令组的每个子命令都能用自己的名字写进规则，且只管到它自己', () => {
    // Guards against a subcommand borrowing another's item: a rule naming it would then be an
    // unknown name, which stops every command
    for (const g of COMMAND_GROUPS)
      for (const sub of g.subcommands) {
        const own = `${g.name}.${sub.name}`;
        process.env.LARKX_DENY = own;
        const { rules } = loadRules(fakeAuth());
        const denied = g.subcommands.filter((x) => {
          const p = typeof x.access === 'string' ? x.access : x.access({});
          return !decide(rules, p).allowed;
        });
        expect([own, denied.map((x) => x.name)]).toEqual([own, [sub.name]]);
      }
  });

  test('group 的每个动作都落到登记过的权限项上', () => {
    const actions = cmd('group').positionals?.[0]?.choices ?? [];
    expect(actions.length).toBeGreaterThan(0);
    for (const action of actions)
      expect(isPermission(permissionFor('group', [action, 'c1', 'x']))).toBe(true);
  });

  test('越具体的规则越优先，同一级 deny 优先，都没命中则允许', () => {
    expect(decide({ allow: [], deny: [] }, 'send')).toEqual({ allowed: true });
    expect(decide({ allow: ['send'], deny: ['*'] }, 'send')).toEqual({
      allowed: true,
      rule: 'allow send',
    });
    expect(decide({ allow: ['send'], deny: ['outbound'] }, 'forward').allowed).toBe(false);
    expect(decide({ allow: ['manage'], deny: ['group.add'] }, 'group.add')).toEqual({
      allowed: false,
      rule: 'deny group.add',
    });
    expect(decide({ allow: ['group.add'], deny: ['group'] }, 'group.add').allowed).toBe(true);
    expect(decide({ allow: [], deny: ['group'] }, 'group.rename').rule).toBe('deny group');
    expect(decide({ allow: ['outbound'], deny: ['outbound'] }, 'send').allowed).toBe(false);
  });

  test('全局规则来自环境变量；账号有自己的规则时整体替代全局规则', () => {
    process.env.LARKX_DENY = 'outbound, manage';
    process.env.LARKX_ALLOW = '["send"]';
    expect(loadRules(fakeAuth()).rules).toEqual({ allow: ['send'], deny: ['outbound', 'manage'] });

    saveAccountRules(fakeAuth(), { allow: ['query'], deny: ['*'] });
    expect(loadRules(fakeAuth())).toMatchObject({
      rules: { allow: ['query'], deny: ['*'] },
      own: true,
    });
    expect(loadRules(fakeAuth('7000000000000000002')).rules.deny).toEqual(['outbound', 'manage']);
    expect(loadRules(fakeAuth('')).rules.allow).toEqual(['send']);

    saveAccountRules(fakeAuth(), null);
    expect(JSON.parse(readFileSync(join(home, 'permissions.json'), 'utf8'))).toEqual({});
    expect(loadRules(fakeAuth()).own).toBe(false);
  });

  test('规则里有不认识的名字或权限文件损坏时报错，不放行', () => {
    process.env.LARKX_DENY = 'outbund';
    expect(() => loadRules(fakeAuth())).toThrow('不认识的名字: outbund');
    delete process.env.LARKX_DENY;
    expect(() => saveAccountRules(fakeAuth(), { allow: ['sned'], deny: [] })).toThrow('sned');
    writeFileSync(join(home, 'permissions.json'), '{');
    expect(() => loadRules(fakeAuth())).toThrow('读取权限文件');
    writeFileSync(join(home, 'permissions.json'), '[]');
    expect(() => loadRules(fakeAuth())).toThrow('权限文件');
  });
});

describe('库的权限检查', () => {
  test('只检查最外层调用；传入的回调在检查范围之外执行', async () => {
    const checked: Permission[] = [];
    const obj = {
      async outer(cb?: () => Promise<unknown>) {
        await this.inner();
        return cb ? cb() : 'ok';
      },
      async inner() {
        return 1;
      },
    };
    guardMethods(obj, { outer: 'listen', inner: 'get' }, (p) => {
      checked.push(p);
      if (p === 'get') throw new PermissionDenied(p, 'deny get', '传入的规则');
    });
    expect(await obj.outer()).toBe('ok');
    expect(checked).toEqual(['listen']);
    await expect(obj.inner()).rejects.toBeInstanceOf(PermissionDenied);
    await expect(obj.outer(() => obj.inner())).rejects.toThrow('deny get');
    // Concurrent outer calls each check on their own
    await Promise.all([obj.outer(), obj.outer()]);
    expect(checked.filter((p) => p === 'listen')).toHaveLength(4);
  });

  test('客户端：不传 permissions 时不检查；传了时被拒绝的方法抛 PermissionDenied', async () => {
    const api = spyOn(LarkClient.prototype, 'api').mockImplementation(async () => ({}));
    try {
      process.env.LARKX_DENY = '*';
      const open = await LarkClient.create(fakeAuth());
      expect(await open.scheduledMessages('c1')).toEqual([]);

      const c = await LarkClient.create(fakeAuth(), { permissions: { allow: [], deny: ['api'] } });
      // Internal gateway calls are not subject to the api rule
      expect(await c.scheduledMessages('c1')).toEqual([]);
      const err = await c.api('x').catch((e) => e);
      expect(err).toBeInstanceOf(PermissionDenied);
      expect(err).toMatchObject({ permission: 'api', group: 'system', rule: 'deny api' });

      await expect(
        LarkClient.create(fakeAuth(), { permissions: { allow: ['x'], deny: [] } }),
      ).rejects.toThrow('不认识的名字: x');
    } finally {
      api.mockRestore();
    }
  });

  test('任务和日历：库方法与同名子命令归同一个权限项，只拒绝那一项就拦得住', async () => {
    // Guards against the library's own table drifting from the commands: a rule would then stop
    // the command but not the method
    const api = spyOn(LarkClient.prototype, 'api').mockImplementation(async () => ({}));
    try {
      for (const [group, Domain] of [
        ['task', Tasks],
        ['cal', Calendar],
      ] as const) {
        const subs = COMMAND_GROUPS.find((g) => g.name === group)?.subcommands ?? [];
        const shared = subs.map((x) => x.name).filter((name) => name in Domain.prototype);
        expect(shared.length).toBeGreaterThan(0);
        for (const name of shared) {
          const own = `${group}.${name}`;
          const permissions = { allow: [], deny: [own] };
          const domain = new Domain(await LarkClient.create(fakeAuth(), { permissions }));
          const call = (domain as unknown as Record<string, () => Promise<unknown>>)[name];
          const e = await call?.call(domain).catch((x: unknown) => x);
          expect([own, e instanceof PermissionDenied]).toEqual([own, true]);
        }
      }
    } finally {
      api.mockRestore();
    }
  });

  test('客户端：permissions 为 true 时按账号规则检查，改了规则立即生效', async () => {
    const api = spyOn(LarkClient.prototype, 'api').mockImplementation(async () => ({}));
    try {
      const c = await LarkClient.create(fakeAuth(), { permissions: true });
      expect(await c.scheduledMessages('c1')).toEqual([]);
      saveAccountRules(fakeAuth(), { allow: [], deny: ['scheduled'] });
      await expect(c.scheduledMessages('c1')).rejects.toThrow('deny scheduled');
      // Sends map to send / send-image / send-file by content; when denied, it throws before
      // going online
      saveAccountRules(fakeAuth(), { allow: [], deny: ['outbound'] });
      await expect(c.sendMessage('c1', { file: new Uint8Array(), name: 'a.txt' })).rejects.toThrow(
        '权限不允许执行 send-file(分组 outbound)',
      );
      await expect(c.sendMessage('c1', { image: new Uint8Array() })).rejects.toThrow('send-image');
      await expect(c.sendMsg('你好', 'c1')).rejects.toThrow('权限不允许执行 send(');
    } finally {
      api.mockRestore();
    }
  });
});

describe('只读规则下不新建会话', () => {
  const PEER = '7100000000000000001';
  const READ_ONLY = { allow: ['local', 'query'], deny: ['*'] };

  /** A client on a fake gateway where no direct chat exists; records every request sent. */
  async function onEmptyGateway(run: (c: LarkClient, sent: string[]) => Promise<void>, o = {}) {
    const sent: string[] = [];
    const api = spyOn(LarkClient.prototype, 'api').mockImplementation(async (type) => {
      sent.push(String(type));
      return type === 'chats.CheckP2PChatsExistByUserRequest'
        ? { exists: { [PEER]: false, [ME]: false } }
        : {};
    });
    const post = spyOn(LarkClient.prototype, 'gatewayPost').mockImplementation(async (packet) => {
      sent.push(`cmd ${(packet as unknown as { cmd: number }).cmd}`);
      return new Uint8Array();
    });
    const c = await LarkClient.create(fakeAuth(), o);
    const create = spyOn(LarkClient, 'create').mockImplementation(async () => c);
    try {
      await run(c, sent);
    } finally {
      for (const m of [api, post, create]) m.mockRestore();
    }
  }
  const CREATE_CHAT = `cmd ${resolveCmd('chats.PutChatRequest').cmd}`;
  const exec = (name: string, argv: string[]) => cmd(name).run(parse('larkx-cli', cmd(name), argv));

  test('读取类命令找不到私聊时报错退出，不发新建请求；发送照旧新建', async () => {
    await onEmptyGateway(async (_c, sent) => {
      for (const [name, argv] of [
        ['history', [`user:${PEER}`]],
        ['self-chat', []],
      ] as [string, string[]][]) {
        expect(decide(READ_ONLY, permissionFor(name, argv)).allowed).toBe(true);
        expect(await exec(name, argv)).toBe(1);
      }
      expect(sent.length).toBeGreaterThan(0);
      expect(sent).not.toContain(CREATE_CHAT);
      expect(sent).not.toContain('chats.PutChatRequest');

      expect(decide(READ_ONLY, permissionFor('send', [`user:${PEER}`, '你好'])).allowed).toBe(
        false,
      );
      await exec('send', [`user:${PEER}`, '你好']);
      expect(sent).toContain(CREATE_CHAT);
    });
  });

  test('库：会新建会话的方法被只读规则拒绝，查已有私聊的方法放行', async () => {
    await onEmptyGateway(
      async (c, sent) => {
        for (const call of [() => c.directChat(PEER), () => c.createChat(PEER), () => c.selfChat()])
          await expect(call()).rejects.toBeInstanceOf(PermissionDenied);
        expect(sent).toEqual([]);
        expect(await c.findDirectChat(PEER)).toBeNull();
        expect(sent).not.toContain(CREATE_CHAT);
      },
      { permissions: READ_ONLY },
    );
  });
});

describe('命令行的权限检查', () => {
  test('被拒绝时退出码 126 并说明规则，帮助不受影响；账号规则替代全局规则', () => {
    const main = join(import.meta.dir, '../src/cli/main.ts');
    const env: Record<string, string> = {
      PATH: process.env.PATH ?? '',
      HOME: home,
      LARKX_HOME: home,
    };
    const run = (argv: string[], extra: Record<string, string> = {}) =>
      Bun.spawnSync(['bun', main, ...argv], { cwd: home, env: { ...env, ...extra } });

    const denied = run(['config'], { LARKX_DENY: 'local' });
    expect(denied.exitCode).toBe(126);
    expect(denied.stderr.toString()).toContain('权限不允许执行 config(分组 local)');
    expect(denied.stderr.toString()).toContain('deny local');
    expect(run(['config', '-h'], { LARKX_DENY: 'local' }).exitCode).toBe(0);
    expect(run(['config']).exitCode).toBe(0);
    expect(run(['config'], { LARKX_DENY: 'nope' }).exitCode).toBe(1);

    writeFileSync(join(home, 'credentials.json'), JSON.stringify({ user_id: ME, cookies: {} }));
    saveAccountRules(fakeAuth(), { allow: [], deny: ['config'] });
    expect(run(['config']).exitCode).toBe(126);
    expect(run(['chats'], { LARKX_DENY: 'chats' }).exitCode).toBe(0);
    const edit = run(['permissions', 'edit']);
    expect(edit.exitCode).toBe(2);
    expect(edit.stderr.toString()).toContain('需要在终端里运行');
    expect(run(['permissions', 'clear']).exitCode).toBe(0);
    expect(run(['config']).exitCode).toBe(0);
  });
});

describe('只改自己创建的文档（LARKX_OWN_DOCS_ONLY）', () => {
  test('按创建者核对，不按所有者；认不出自己或创建者时不放行', () => {
    // Guards the edit boundary: ownership can be transferred to me, creation can't
    const OTHER = '7000000000000000002';
    expect(() =>
      checkCreator({ creatorId: ME, creatorName: '同事甲' }, ME, 'doc.write'),
    ).not.toThrow();
    expect(() =>
      checkCreator({ creatorId: OTHER, creatorName: '同事乙' }, ME, 'doc.write'),
    ).toThrow(NotOwnDocument);
    expect(() => checkCreator({ creatorId: '', creatorName: '' }, ME, 'doc.append')).toThrow(
      NotOwnDocument,
    );
    expect(() => checkCreator({ creatorId: '', creatorName: '' }, '', 'doc.append')).toThrow(
      NotOwnDocument,
    );
  });

  test('没法逐篇核对的编辑命令在开关打开时直接以 126 拒绝，不联网', () => {
    // Guards against an edit command slipping past the switch unwrapped
    const main = join(import.meta.dir, '../src/cli/main.ts');
    const env = { PATH: process.env.PATH ?? '', HOME: home, LARKX_HOME: home };
    const run = (argv: string[], extra: Record<string, string> = {}) =>
      Bun.spawnSync(['bun', main, ...argv], { cwd: home, env: { ...env, ...extra } });
    const on = { LARKX_OWN_DOCS_ONLY: 'true' };
    for (const argv of [
      ['doc', 'rm', 'tok1'],
      ['doc', 'mv', 'tok1'],
      ['doc', 'whiteboard-rm', 'wb1', 'n1'],
      ['doc', 'upload', 'x.md', '--replace', 'tok1'],
    ])
      expect(run(argv, on).exitCode).toBe(126);
    // Without the switch they get as far as needing a login
    expect(run(['doc', 'rm', 'tok1']).exitCode).not.toBe(126);
  });
});

const plain = (lines: string[]) => lines.map(stripVTControlCharacters);
const press = (ed: PermissionEditor, ...names: string[]) =>
  names.map((name) => ed.handle({ name }));
const line = (ed: PermissionEditor, key: string) =>
  plain(ed.render(200, 100)).find((l) =>
    l
      .slice(2)
      .trimStart()
      .replace(/^[▸▾] /, '')
      .startsWith(`${key} `),
  ) ?? '';

describe('权限编辑器', () => {
  test('分组折叠展开、逐项切换，结果实时反映生效规则', () => {
    const ed = new PermissionEditor({ allow: [], deny: ['outbound'] }, '标题');
    expect(ed.rows().map((r) => r.key)).toEqual(['*', ...Object.keys(GROUPS)]);
    expect(line(ed, 'outbound')).toMatch(/outbound\s+拒绝 {2}→ 拒绝/);

    press(ed, 'down', 'down', 'down', 'right'); // Move the cursor to outbound and expand it
    expect(ed.rows().some((r) => r.key === 'send')).toBe(true);
    expect(line(ed, 'send')).toMatch(/send\s+继承 {2}→ 拒绝 {2}由 deny outbound 决定/);

    press(ed, 'down', 'a'); // Allow send on its own
    expect(ed.rules()).toEqual({ allow: ['send'], deny: ['outbound'] });
    expect(line(ed, 'send')).toMatch(/send\s+允许 {2}→ 允许/);
    press(ed, 'space'); // allow → deny
    expect(ed.rules()).toEqual({ allow: [], deny: ['outbound', 'send'] });
    press(ed, 'space'); // deny → inherit
    expect(ed.rules()).toEqual({ allow: [], deny: ['outbound'] });

    press(ed, 'left'); // Collapsing on a child moves the cursor back to the group
    expect(ed.rows()[ed.cursor]?.key).toBe('outbound');
    press(ed, 'i');
    expect(ed.rules().deny).toEqual([]);
    expect(line(ed, '*')).toMatch(/\*\s+继承 {2}→ 允许/);
  });

  test('树里没有的规则原样保留；有修改时退出要确认', () => {
    const ed = new PermissionEditor({ allow: [], deny: ['scheduled'] }, '标题', '说明');
    expect(plain(ed.render(200, 100)).join('\n')).toContain('deny scheduled');
    expect(press(ed, 'q')).toEqual(['quit']); // Unchanged: quits right away

    press(ed, 'd'); // The cursor is on *
    expect(ed.rules().deny).toEqual(['scheduled', '*']);
    expect(press(ed, 'q')).toEqual([undefined]);
    expect(ed.confirming).toBe(true);
    expect(press(ed, 'x')).toEqual([undefined]); // Any other key goes back to editing
    expect(press(ed, 'escape', 's')).toEqual([undefined, 'save']);
    expect(ed.handle({ name: 'c', ctrl: true })).toBe('quit');
  });

  test('列表放不下时随光标滚动，行数不超过终端高度', () => {
    const ed = new PermissionEditor({ allow: [], deny: [] }, '标题');
    press(ed, 'down', 'right', 'down', 'down', 'right');
    for (let i = 0; i < ed.rows().length; i++) press(ed, 'down');
    const screen = plain(ed.render(60, 12));
    expect(screen.length).toBeLessThanOrEqual(12);
    expect(screen.some((l) => l.startsWith('› '))).toBe(true);
  });
});
