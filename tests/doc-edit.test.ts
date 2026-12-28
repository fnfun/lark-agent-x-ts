import { describe, expect, test } from 'bun:test';
import {
  DocEditor,
  type MediaPlacement,
  newBlockId,
  OverwriteFailed,
  operationId,
} from '../src/domains/doc-edit.js';
import { docxToMarkdown } from '../src/domains/docx-markdown.js';
import {
  attributedText,
  parseInline,
  parseMarkdown,
  replaceAttributed,
} from '../src/domains/markdown-docx.js';
import { NetworkError } from '../src/http.js';
import type { WebRequest, WebSession } from '../src/web.js';

type Dict = Record<string, unknown>;

/**
 * Runs DocEditor.append against a fake server and rebuilds the document the server would hold
 * from the committed change map (new blocks' `oi` data, the root's `li` inserts).
 */
async function appendAndRebuild(markdown: string) {
  let changeMap: Record<string, { payload: { ops: { p: unknown[]; action: Dict }[] } }> = {};
  const web = {
    json: async (_m: string, path: string, o: WebRequest = {}) => {
      if (path.endsWith('client_vars'))
        return { code: 0, data: { block_map: { D: { version: 1, data: { children: [] } } } } };
      if (path.endsWith('/user/')) return { code: 0, data: { suid: 'u1' } };
      changeMap = (o.json as { change_map: typeof changeMap }).change_map;
      return { code: 0, data: { type: 'ACCEPT_COMMIT' } };
    },
  } as unknown as WebSession;
  await new DocEditor(web).append('D', markdown);
  const map: Record<string, { data: Dict }> = {};
  for (const [id, change] of Object.entries(changeMap))
    if (id !== 'D') map[id] = { data: change.payload.ops[0]?.action.oi as Dict };
  const children = (changeMap.D?.payload.ops ?? []).map((o) => o.action.li);
  map.D = { data: { type: 'page', children, text: attributedText([{ text: '标题' }], 'u1') } };
  return docxToMarkdown(map, 'D').markdown;
}

describe('Markdown 写入文档', () => {
  test('Markdown 经编辑器写进去再读回来一致（标题、段落、嵌套列表、有序、待办、引用、代码、分割线、表格、行内样式和链接）', async () => {
    const body = [
      '# 一级',
      '',
      '## 二级',
      '',
      '正文 **粗** *斜* ~~删~~ `码` [链](https://example.com/a?b=1)',
      '',
      '- 甲',
      '  - 甲一',
      '- 乙',
      '',
      '1. 第一',
      '2. 第二',
      '',
      '- [ ] 未完成',
      '- [x] 已完成',
      '',
      '> 引用',
      '',
      '```python',
      'print(1)',
      'print(2)',
      '```',
      '',
      '| 城市 | 人口 |',
      '| --- | --- |',
      '| 北京 \\| 首都 | **2184** |',
      '',
      '---',
    ].join('\n');
    expect(await appendAndRebuild(body)).toBe(`# 标题\n\n${body}\n`);
  });

  test('连续的行并成一段；代码块语言按显示名记录，未写语言为 PlainText', () => {
    const blocks = parseMarkdown('第一行\n第二行\n\n```ts\nlet a\n```\n\n```\nx\n```');
    expect(blocks.map((b) => [b.type, b.runs?.map((r) => r.text).join(''), b.language])).toEqual([
      ['text', '第一行 第二行', undefined],
      ['code', 'let a', 'TypeScript'],
      ['code', 'x', 'PlainText'],
    ]);
  });

  test('行内样式可嵌套（链接里的粗体同时带两种样式）', () => {
    expect(parseInline('前**[粗链](http://a.b)**后')).toEqual([
      { text: '前' },
      { text: '粗链', bold: true, link: 'http://a.b' },
      { text: '后' },
    ]);
  });

  test('属性池：0 号是作者，样式和链接按出现顺序编号；长度按 UTF-16 计、36 进制', () => {
    const t = attributedText(
      [
        { text: 'a'.repeat(40) },
        { text: '😀', bold: true },
        { text: 'x', bold: true, link: 'a b' },
      ],
      'u1',
    );
    expect(t.apool.numToAttrib).toEqual({
      0: ['author', 'u1'],
      1: ['bold', 'true'],
      2: ['link', 'a%20b'],
    });
    expect(t.initialAttributedTexts.attribs[0]).toBe('*0+14*0*1+2*0*1*2+1');
  });

  test('块 id：dox + 文档的两位操作码 + 随机字符，共 27 位；不以 dox 开头的文档 token 先还原再取', () => {
    expect(operationId('doxlgAAAAAAAAAAAAAAAAAAAAAA')).toBe('lg');
    const scrambled = 'ABCDdEFGHoIJKLxMNOPlQRSTgUV';
    expect(operationId(scrambled)).toBe('lg');
    expect(newBlockId(scrambled)).toMatch(/^doxlg[0-9A-Za-z]{22}$/);
  });

  test('追加：新块版本 0、子块挂在父块下；根块在原有子块之后依次插入', async () => {
    const commits: Dict[] = [];
    const web = {
      json: async (_m: string, path: string, o: WebRequest = {}) => {
        if (path.endsWith('client_vars'))
          return {
            code: 0,
            data: { block_map: { D: { version: 5, data: { children: ['x1', 'x2'] } } } },
          };
        if (path.endsWith('/user/')) return { code: 0, data: { suid: 'u1' } };
        commits.push((o.json as { change_map: Dict }).change_map);
        return { code: 0, data: { type: 'ACCEPT_COMMIT' } };
      },
    } as unknown as WebSession;
    const editor = new DocEditor(web);
    expect(await editor.append('D', '- 甲\n  - 甲一\n\n段落')).toBe(2);
    const changes = commits[0] as Record<
      string,
      { version: number; payload: { ops: { p: unknown[]; action: Dict }[] } }
    >;
    const root = changes.D;
    expect(root?.version).toBe(5);
    const added = root?.payload.ops.map((o) => [o.p, o.action.li]) ?? [];
    expect(added.map(([p]) => p)).toEqual([
      ['children', 2],
      ['children', 3],
    ]);
    const bullet = changes[added[0]?.[1] as string];
    const data = bullet?.payload.ops[0]?.action.oi as { parent_id: string; children: string[] };
    expect([bullet?.version, data.parent_id]).toEqual([0, 'D']);
    const child = changes[data.children[0] as string]?.payload.ops[0]?.action.oi as {
      parent_id: string;
    };
    expect(child.parent_id).toBe(String(added[0]?.[1]));
  });

  test('多行文字按服务端规则编码：同属性的一段在最后一个换行处切开，前半带 |换行数', () => {
    expect(attributedText([{ text: 'a\nbb\nc' }], 'u').initialAttributedTexts.attribs[0]).toBe(
      '*0|2+5*0+1',
    );
    expect(
      attributedText([{ text: 'x\n' }, { text: 'y', bold: true }], 'u').initialAttributedTexts
        .attribs[0],
    ).toBe('*0|1+2*0*1+1');
  });

  test('替换保留每个字原有的属性（含不认识的属性编号），新字沿用被替换的第一个字的属性', () => {
    // 0 author, 1 bold, 7 an attribute this project does not know (say a colour).
    expect(replaceAttributed('今天很好', '*0+2*0*1*7+2', '很好', '晴朗无云')).toEqual({
      text: '今天晴朗无云',
      attribs: '*0+2*0*1*7+4',
      count: 1,
    });
    expect(replaceAttributed('a\nab', '*0|1+2*0+2', 'a', 'XY')?.text).toBe('XY\nXYb');
    expect(replaceAttributed('abc', '*0+3', 'z', 'y')).toBeNull();
  });

  test('查找替换：只改命中的块，按块的当前版本提交 od/oi', async () => {
    const text = (t: string, attribs: string) => ({
      apool: { nextNum: 1, numToAttrib: { 0: ['author', 'u1'] } },
      initialAttributedTexts: { text: { 0: t }, attribs: { 0: attribs } },
    });
    const commits: Dict[] = [];
    const web = {
      json: async (_m: string, path: string, o: WebRequest = {}) => {
        if (path.endsWith('client_vars'))
          return {
            code: 0,
            data: {
              block_sequence: ['D'],
              block_map: {
                D: {
                  version: 3,
                  data: { type: 'page', text: text('测试标题', '*0+4'), children: ['a', 'b'] },
                },
                a: { version: 2, data: { type: 'text', text: text('要测试', '*0+3') } },
                b: { version: 9, data: { type: 'text', text: text('无关', '*0+2') } },
              },
            },
          };
        commits.push((o.json as { change_map: Dict }).change_map);
        return { code: 0, data: { type: 'ACCEPT_COMMIT' } };
      },
    } as unknown as WebSession;
    expect(await new DocEditor(web).replace('D', '测试', '核对')).toEqual({
      replaced: 1,
      blocks: 1,
      skipped: 0,
    });
    const change = (
      commits[0] as Record<
        string,
        { version: number; payload: { ops: { p: string[]; action: Dict }[] } }
      >
    ).a;
    expect(change?.version).toBe(2);
    const op = change?.payload.ops[0];
    expect(op?.p).toEqual(['text']);
    expect(op?.action.oi).toMatchObject({ initialAttributedTexts: { text: { 0: '要核对' } } });
    expect(Object.keys(commits[0] as Dict)).toEqual(['a']);
  });

  test('单独成行的图片：先建空 token 的图片块（尺寸取自文件头），再挂在该块上传，最后写回 token；读不到图片时什么都不写', async () => {
    // A 3×2 PNG header is enough for the size; the body is never decoded.
    const png = new Uint8Array(33);
    png.set([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0,
      3, 0, 0, 0, 2,
    ]);
    const commits: Record<
      string,
      { version: number; payload: { ops: { p: unknown[]; action: Dict }[] } }
    >[] = [];
    const uploads: WebRequest[] = [];
    const web = {
      origin: async () => 'https://tenant.feishu.cn',
      json: async (_m: string, path: string, o: WebRequest = {}) => {
        if (path.endsWith('client_vars'))
          return {
            code: 0,
            data: { block_map: { D: { version: 1, data: { children: ['old'] } } } },
          };
        if (path.endsWith('/user/')) return { code: 0, data: { suid: 'u1' } };
        if (path.includes('upload')) {
          uploads.push(o);
          return { code: 0, data: { file_token: 'F1' } };
        }
        commits.push((o.json as { change_map: (typeof commits)[number] }).change_map);
        return { code: 0, data: { type: 'ACCEPT_COMMIT' } };
      },
    } as unknown as WebSession;
    const editor = new DocEditor(web);
    await editor.append('D', '![红色 **方块**](a/red.png)', {
      loadImage: async (src) => ({ data: png, name: src.split('/').pop() as string }),
    });
    const [created, token] = commits;
    const imageId = created?.D?.payload.ops[0]?.action.li as string;
    expect(created?.[imageId]?.payload.ops[0]?.action.oi).toMatchObject({
      image: { token: '', width: 3, height: 2, mimeType: 'image/png', name: 'red.png' },
    });
    expect(uploads[0]?.query).toMatchObject({
      mount_point: 'docx_image',
      mount_node_token: imageId,
    });
    expect(JSON.parse(String(uploads[0]?.query?.['ext[extra]']))).toEqual({
      drive_route_token: 'D',
    });
    expect(token?.[imageId]).toMatchObject({
      version: 1,
      payload: { ops: [{ p: ['image', 'token'], action: { od: '', oi: 'F1' } }] },
    });

    commits.length = 0;
    await expect(
      editor.overwrite('D', '![x](missing.png)', {
        loadImage: async () => {
          throw new Error('读取图片失败');
        },
      }),
    ).rejects.toThrow('读取图片失败');
    expect(commits).toHaveLength(0);
  });

  test('附件：文末挂一个 Preview 视图块、里面是空 token 的文件块；挂在文件块上传后写回 token，读回来是 [文件名](token)', async () => {
    const commits: Record<
      string,
      { version: number; payload: { ops: { p: unknown[]; action: Dict }[] } }
    >[] = [];
    const uploads: WebRequest[] = [];
    const web = {
      origin: async () => 'https://tenant.feishu.cn',
      json: async (_m: string, path: string, o: WebRequest = {}) => {
        if (path.endsWith('client_vars'))
          return {
            code: 0,
            data: { block_map: { D: { version: 4, data: { children: ['old'] } } } },
          };
        if (path.endsWith('/user/')) return { code: 0, data: { suid: 'u1' } };
        if (path.includes('upload')) {
          uploads.push(o);
          return { code: 0, data: { file_token: 'F1' } };
        }
        commits.push((o.json as { change_map: (typeof commits)[number] }).change_map);
        return { code: 0, data: { type: 'ACCEPT_COMMIT' } };
      },
    } as unknown as WebSession;
    const n = await new DocEditor(web).attach('D', [
      { data: new TextEncoder().encode('内容'), name: '说明.txt' },
    ]);
    expect(n).toBe(1);
    const [created, token] = commits;
    expect(created?.D?.version).toBe(4);
    expect(created?.D?.payload.ops[0]?.p).toEqual(['children', 1]);
    const viewId = created?.D?.payload.ops[0]?.action.li as string;
    const view = created?.[viewId]?.payload.ops[0]?.action.oi as Dict & { children: string[] };
    expect(view).toMatchObject({ type: 'view', parent_id: 'D', view_type: 'Preview' });
    const fileId = view.children[0] as string;
    const file = created?.[fileId]?.payload.ops[0]?.action.oi as Dict;
    expect(file).toMatchObject({
      type: 'file',
      parent_id: viewId,
      file: { token: '', mimeType: 'text/plain', size: 6, name: '说明.txt' },
    });
    expect(uploads[0]?.query).toMatchObject({ mount_point: 'docx_file', mount_node_token: fileId });
    expect(token?.[fileId]).toMatchObject({
      version: 1,
      payload: { ops: [{ p: ['file', 'token'], action: { od: '', oi: 'F1' } }] },
    });
    const map: Record<string, { data: Dict }> = {
      D: {
        data: { type: 'page', children: [viewId], text: attributedText([{ text: '标题' }], 'u1') },
      },
      [viewId]: { data: view },
      [fileId]: { data: { ...file, file: { ...(file.file as Dict), token: 'F1' } } },
    };
    expect(docxToMarkdown(map, 'D').markdown).toBe('# 标题\n\n[说明.txt](F1)\n');
  });
});

/**
 * A fake server holding a document's block map: commits apply their ops (new blocks, children
 * inserts and removals, text and token changes, each change bumping the block's version) and uploads
 * answer a token per file name, so a test can read the document back as Markdown. `fault` makes the
 * n-th commit (from 1) fail: refused, lost on the way there, or applied with its answer lost.
 */
function fakeDocServer(
  map: Record<string, { version: number; data: Dict }>,
  failUpload = '',
  fault: (n: number) => 'refused' | 'lost' | 'answer-lost' | undefined = () => undefined,
) {
  const commits: Dict[] = [];
  const web = {
    origin: async () => 'https://tenant.feishu.cn',
    json: async (_m: string, path: string, o: WebRequest = {}) => {
      if (path.endsWith('client_vars'))
        return {
          code: 0,
          data: { block_map: structuredClone(map), block_sequence: ['D'], has_more: false },
        };
      if (path.endsWith('/user/')) return { code: 0, data: { suid: 'u1' } };
      if (path.includes('upload')) {
        const name = String(o.query?.name ?? '');
        if (name === failUpload) return { code: 1, msg: '上传失败' };
        return { code: 0, data: { file_token: `tok-${name}` } };
      }
      const changeMap = (o.json as { change_map: Record<string, Dict> }).change_map;
      commits.push(changeMap);
      const failure = fault(commits.length);
      if (failure === 'refused') return { code: 1, msg: 'invalid param' };
      if (failure === 'lost') throw new NetworkError('网络请求失败');
      for (const [id, change] of Object.entries(changeMap)) {
        const c = change as { version: number; payload: { ops: { p: unknown[]; action: Dict }[] } };
        const known = map[id];
        if (known && known.version !== c.version) throw new Error(`${id} 版本不对`);
        for (const op of c.payload.ops) {
          const [field, key] = op.p as [string?, (string | number)?];
          if (field === undefined) map[id] = { version: 1, data: op.action.oi as Dict };
          else {
            const data = (map[id] as { data: Dict }).data;
            if (field === 'children') {
              const kids = data.children as string[];
              if (op.action.li) kids.splice(key as number, 0, op.action.li as string);
              else if (kids[key as number] === op.action.ld) kids.splice(key as number, 1);
              else throw new Error('删的块不在那个位置');
            } else if (field === 'text') data.text = op.action.oi;
            else (data[field] as Dict)[key as string] = op.action.oi;
          }
        }
        if (known) known.version++;
      }
      if (failure === 'answer-lost') throw new NetworkError('网络请求失败');
      return { code: 0, data: { type: 'ACCEPT_COMMIT' } };
    },
  } as unknown as WebSession;
  return { web, commits };
}

describe('把图片与附件放回占位处', () => {
  // A 3×2 PNG header is enough for the size
  const png = new Uint8Array(33);
  png.set([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 3,
    0, 0, 0, 2,
  ]);
  const b = (data: Dict, version = 3) => ({ version, data });
  const t = (s: string, parent: string) =>
    b({ type: 'text', parent_id: parent, children: [], text: attributedText([{ text: s }], 'u1') });
  /** A document: a paragraph, a lone image marker, a table cell with a marker before its text, and a
   * paragraph ending with an attachment marker. */
  const doc = () => ({
    D: b({
      type: 'page',
      text: attributedText([{ text: '标题' }], 'u1'),
      children: ['p1', 'm1', 'tb', 'p2'],
    }),
    p1: t('开头', 'D'),
    m1: t('IMG0', 'D'),
    tb: b({
      type: 'table',
      parent_id: 'D',
      rows_id: ['r'],
      columns_id: ['c'],
      cell_set: { rc: { block_id: 'cell' } },
    }),
    cell: b({ type: 'table_cell', parent_id: 'tb', children: ['ct'] }),
    ct: t('IMG1\n设计稿说明', 'cell'),
    p2: t('详见附件FILE0', 'D'),
  });
  const items = (): MediaPlacement[] => [
    { marker: 'IMG0', kind: 'image', file: { data: png, name: 'a.png' }, caption: '第一张' },
    { marker: 'IMG1', kind: 'image', file: { data: png, name: 'b.png' } },
    { marker: 'FILE0', kind: 'file', file: { data: new Uint8Array(3), name: '录屏.mp4' } },
  ];

  test('独占一段的占位换成图片；表格里的图片留在单元格、排在说明前；文字里的附件接在这段后面', async () => {
    const map = doc();
    const { web } = fakeDocServer(map);
    const r = await new DocEditor(web).placeMedia('D', [
      ...items(),
      { marker: 'NOPE', kind: 'file', file: { data: new Uint8Array(1), name: 'x.txt' } },
    ]);
    expect(r).toEqual({ placed: ['IMG0', 'IMG1', 'FILE0'], failed: [], missing: ['NOPE'] });
    // 占位那一段整段换掉，不留空段
    const texts = (map.D.data.children as string[]).map(
      (id) =>
        (map[id as keyof typeof map]?.data.text as { initialAttributedTexts?: { text: Dict } })
          ?.initialAttributedTexts?.text[0],
    );
    expect(texts).not.toContain('');
    expect(docxToMarkdown(map, 'D').markdown.split('\n')).toEqual([
      '# 标题',
      '',
      '开头',
      '',
      '![第一张](tok-a.png)',
      '',
      '| ![](tok-b.png)<br>设计稿说明 |',
      '| --- |',
      '',
      '详见附件',
      '',
      '[录屏.mp4](tok-录屏.mp4)',
      '',
    ]);
  });

  test('传不上的不留空块，占位处写上文件名；其余照常放好', async () => {
    const map = doc();
    const { web } = fakeDocServer(map, 'b.png');
    const r = await new DocEditor(web).placeMedia('D', items());
    expect(r.failed.map((f) => f.marker)).toEqual(['IMG1']);
    const md = docxToMarkdown(map, 'D').markdown;
    expect(md).toContain('| b.png<br>设计稿说明 |');
    expect(md).not.toContain('![](');
    expect(md).toContain('[录屏.mp4](tok-录屏.mp4)');
  });
});

describe('整篇替换中途失败', () => {
  // A 3×2 PNG header is enough for the size
  const png = new Uint8Array(33);
  png.set([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 3,
    0, 0, 0, 2,
  ]);
  const text = (s: string) => ({
    version: 3,
    data: {
      type: 'text',
      parent_id: 'D',
      children: [],
      text: attributedText([{ text: s }], 'u1'),
    } as Dict,
  });
  const ORIGINAL = '# 标题\n\n原文一\n\n原文二\n';
  const BODIES = {
    纯文字: { markdown: '新一\n\n新二', result: '# 标题\n\n新一\n\n新二\n' },
    带图片: { markdown: '新一\n\n![](a.png)', result: '# 标题\n\n新一\n\n![](tok-a.png)\n' },
  };

  /** Replaces a two-paragraph document's body; returns the failure, if any, and the document after. */
  async function overwrite(
    markdown: string,
    fault: Parameters<typeof fakeDocServer>[2],
    o: { failUpload?: string; unreadable?: boolean } = {},
  ) {
    const map: Record<string, { version: number; data: Dict }> = {
      D: {
        version: 5,
        data: {
          type: 'page',
          text: attributedText([{ text: '标题' }], 'u1'),
          children: ['a', 'b'],
        },
      },
      a: text('原文一'),
      b: text('原文二'),
    };
    const { web, commits } = fakeDocServer(map, o.failUpload, fault);
    const json = web.json.bind(web);
    web.json = async (method, path, req) => {
      if (o.unreadable && commits.length && path.endsWith('client_vars'))
        throw new NetworkError('读不到');
      return json(method, path, req);
    };
    const failure = await new DocEditor(web)
      .overwrite('D', markdown, { loadImage: async (src) => ({ data: png, name: src }) })
      .then(
        () => undefined,
        (e: OverwriteFailed) => e,
      );
    return { failure, after: docxToMarkdown(map, 'D').markdown, commits: commits.length };
  }

  test.each(Object.entries(BODIES))(
    '%s：任何一次提交被拒绝，原文都完整保留并报告没有变化；都通过时换成新内容',
    async (_name, { markdown, result }) => {
      const clean = await overwrite(markdown, () => undefined);
      expect(clean.failure).toBeUndefined();
      expect(clean.after).toBe(result);
      for (let refused = 1; refused <= clean.commits; refused++) {
        const r = await overwrite(markdown, (n) => (n === refused ? 'refused' : undefined));
        expect(r.after).toBe(ORIGINAL);
        expect(r.failure).toBeInstanceOf(OverwriteFailed);
        expect(r.failure?.state).toBe('unchanged');
        expect(r.failure?.message).toContain('invalid param');
      }
    },
  );

  test('图片传不上：原文完整保留，不留下半份新内容', async () => {
    const r = await overwrite(BODIES.带图片.markdown, () => undefined, { failUpload: 'a.png' });
    expect(r.after).toBe(ORIGINAL);
    expect(r.failure?.state).toBe('unchanged');
  });

  test('图片传不上、新内容又撤不掉：原文还在，报告为部分写入而不是没有变化', async () => {
    const r = await overwrite(BODIES.带图片.markdown, (n) => (n > 1 ? 'refused' : undefined), {
      failUpload: 'a.png',
    });
    expect(r.after).toContain('原文一\n\n原文二');
    expect(r.after).toContain('新一');
    expect(r.failure?.state).toBe('partial');
  });

  test('提交已生效、只是没收到回应：读回确认后按成功返回', async () => {
    for (const { markdown, result } of Object.values(BODIES)) {
      const total = (await overwrite(markdown, () => undefined)).commits;
      const r = await overwrite(markdown, (n) => (n === total ? 'answer-lost' : undefined));
      expect(r.failure).toBeUndefined();
      expect(r.after).toBe(result);
    }
  });

  test('没收到回应且读回还是原文，或读不回文档：报告状态不确定，保留原始错误', async () => {
    const lost = await overwrite(BODIES.纯文字.markdown, () => 'lost');
    expect(lost.after).toBe(ORIGINAL);
    expect(lost.failure?.state).toBe('unknown');
    expect(lost.failure?.cause).toBeInstanceOf(NetworkError);
    const unread = await overwrite(BODIES.纯文字.markdown, () => 'refused', { unreadable: true });
    expect(unread.failure?.state).toBe('unknown');
  });
});
