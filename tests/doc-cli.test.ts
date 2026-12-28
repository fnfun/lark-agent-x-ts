import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from '../src/cli/args.js';
import type { Command } from '../src/cli/common.js';
import { doc } from '../src/cli/doc.js';
import { DOC_TYPES, type DocType } from '../src/domains/docs.js';
import { WebSession } from '../src/web.js';

const GET_NODE = '/space/api/wiki/v2/tree/get_node/';
let savedHome: string | undefined;
let home: string;
let file: string;
beforeEach(() => {
  savedHome = process.env.LARKX_HOME;
  home = mkdtempSync(join(tmpdir(), 'larkx-doc-'));
  process.env.LARKX_HOME = home;
  file = join(home, 'a.md');
  writeFileSync(file, '正文');
});
afterEach(() => {
  if (savedHome === undefined) delete process.env.LARKX_HOME;
  else process.env.LARKX_HOME = savedHome;
  rmSync(home, { recursive: true, force: true });
});

/**
 * Runs a doc subcommand against a fake Docs server whose wiki links all point at a document of the
 * given type; returns the exit code, stderr and the paths requested after resolving the link.
 */
async function run(argv: string[], wikiType: DocType = 'docx') {
  const paths: string[] = [];
  let stderr = '';
  const json = spyOn(WebSession.prototype, 'json').mockImplementation(async (_method, path) => {
    if (path === GET_NODE)
      return { code: 0, data: { obj_token: 'OBJ', obj_type: DOC_TYPES[wikiType] } };
    paths.push(path);
    return { code: 1, msg: '假服务端' };
  });
  const write = spyOn(process.stderr, 'write').mockImplementation((s) => {
    stderr += String(s);
    return true;
  });
  try {
    const [name, ...rest] = argv;
    const cmd = doc.subcommands.find((c) => c.name === name) as Command;
    return { code: await cmd.run(parse('larkx-cli doc', cmd, rest)), stderr, paths };
  } finally {
    json.mockRestore();
    write.mockRestore();
  }
}

describe('只支持 docx 的编辑命令', () => {
  const edits = (link: string) => [
    ['write', link, '正文'],
    ['append', link, '正文'],
    ['attach', link, file],
  ];

  test('链接是别的类型时，不向文档发任何请求就报错；知识库链接按指向的文档判断', async () => {
    for (const argv of [
      ...edits('https://example.com/sheets/OBJ'),
      ...edits('https://example.com/wiki/W'),
    ]) {
      const r = await run(argv, 'sheet');
      expect([argv[0], r.code, r.paths]).toEqual([argv[0], 1, []]);
      expect(r.stderr).toContain('sheet');
    }
    // An outline is something append takes, but not write or attach
    expect((await run(['write', 'https://example.com/mindnotes/OBJ', '正文'])).paths).toEqual([]);
  });

  test('docx 链接、指向 docx 的知识库链接、裸 token 照常往下走；append 仍接受思维笔记', async () => {
    for (const target of ['https://example.com/docx/OBJ', 'https://example.com/wiki/W', 'OBJ'])
      for (const argv of edits(target)) expect((await run(argv)).paths.length).toBeGreaterThan(0);
    const mindnote = await run(['append', 'https://example.com/mindnotes/OBJ', '--', '- 主题']);
    expect(mindnote.paths.length).toBeGreaterThan(0);
  });
});
