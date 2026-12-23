import { expect, test } from 'bun:test';
import { Minutes, minutesToken } from '../src/domains/minutes.js';
import type { WebRequest, WebSession } from '../src/web.js';

const paragraph = (pid: number) => ({
  pid: String(pid),
  start_time: String(pid * 1000),
  speaker: { user_name: pid % 2 ? '同事甲' : '同事乙' },
  sentences: [
    { contents: [{ content: '第' }, { content: String(pid) }] },
    { contents: [{ content: '段' }] },
  ],
});

test('妙记文字翻页读全：下一页从上一页最后一段开始，重复的那段只留一次', async () => {
  const all = [1, 2, 3, 4, 5].map(paragraph);
  const web = {
    json: async (_method: string, path: string, o: WebRequest = {}) => {
      if (path.endsWith('base_info_v2')) return { code: 0, data: { topic: '周会' } };
      const start = Math.max(
        0,
        all.findIndex((p) => p.pid === o.query?.paragraph_id),
      );
      return {
        code: 0,
        data: { paragraphs: all.slice(start, start + 2), has_more: start + 2 < all.length },
      };
    },
  } as unknown as WebSession;
  const t = await new Minutes(web).transcript('https://t.example.com/minutes/obsg1?from=x');
  expect(t.paragraphs.map((p) => p.text)).toEqual(['第1段', '第2段', '第3段', '第4段', '第5段']);
  expect(t.paragraphs[1]).toMatchObject({ speaker: '同事乙', startMs: 2000 });
  expect(t.exportable).toBe(false);
});

test('妙记链接带参数也能取到 token；别的链接直接拒绝', () => {
  expect(minutesToken('https://t.example.com/minutes/obsg1?from=copy')).toBe('obsg1');
  expect(() => minutesToken('https://t.example.com/docx/abc')).toThrow();
});
