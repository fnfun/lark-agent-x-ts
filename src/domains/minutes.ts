/**
 * Minutes over its web app's APIs (`/minutes/api/...`, read only). Shapes tested on a real Lark
 * account on 2026-12-23 with a meeting shared with it:
 *
 * - `base_info_v2` (object_token) has the topic, the start time and duration in milliseconds, and
 *   `download_options.enable`: whether this account may export the minutes.
 * - `subtitles_v2` pages through the transcript by paragraph; `paragraph_id` starts a page at that
 *   paragraph, inclusive. Each paragraph has its speaker and sentences split into words.
 */
import type { WebSession } from '../web.js';
import { check } from './docs.js';

type Dict = Record<string, unknown>;

export interface MinutesParagraph {
  /** Offset from the start of the recording, in milliseconds. */
  startMs: number;
  /** '' when the speaker was not recognized. */
  speaker: string;
  text: string;
}

export interface MinutesTranscript {
  token: string;
  title: string;
  /** Start of the recording, as a timestamp in milliseconds. */
  startTime: number;
  durationMs: number;
  /** False when the owner lets only managers export the minutes. */
  exportable: boolean;
  paragraphs: MinutesParagraph[];
}

/** A minutes link or a bare token → the token. */
export function minutesToken(urlOrToken: string): string {
  const m = /\/minutes\/([A-Za-z0-9]+)/.exec(urlOrToken);
  const token = m ? (m[1] as string) : urlOrToken.trim();
  if (!/^[A-Za-z0-9]+$/.test(token)) throw new Error(`不是妙记链接: ${urlOrToken}`);
  return token;
}

const list = (v: unknown): Dict[] => (Array.isArray(v) ? (v as Dict[]) : []);

/** Paragraphs asked for per page. */
const PAGE = 200;

export class Minutes {
  constructor(readonly web: WebSession) {}

  /** The whole transcript, with speaker names. */
  async transcript(urlOrToken: string): Promise<MinutesTranscript> {
    const token = minutesToken(urlOrToken);
    const query = { object_token: token, language: 'zh_cn' };
    const info = check(
      await this.web.json('GET', '/minutes/api/base_info_v2', { query }),
      '读取妙记',
    ).data as Dict;
    const paragraphs = new Map<string, MinutesParagraph>();
    let from = '';
    for (;;) {
      const page = check(
        await this.web.json('GET', '/minutes/api/subtitles_v2', {
          query: {
            ...query,
            translate_lang: 'default',
            size: PAGE,
            ...(from ? { paragraph_id: from } : {}),
          },
        }),
        '读取妙记文字',
      ).data as Dict;
      const before = paragraphs.size;
      for (const p of list(page.paragraphs)) {
        from = String(p.pid);
        paragraphs.set(from, {
          startMs: Number(p.start_time ?? 0),
          speaker: String((p.speaker as Dict | undefined)?.user_name ?? ''),
          text: list(p.sentences)
            .flatMap((s) => list(s.contents))
            .map((c) => String(c.content ?? ''))
            .join(''),
        });
      }
      if (page.has_more !== true) break;
      if (paragraphs.size === before) throw new Error('读取妙记文字失败: 翻页没有返回新的段落');
    }
    return {
      token,
      title: String(info.topic ?? ''),
      startTime: Number(info.start_time ?? 0),
      durationMs: Number(info.duration ?? 0),
      exportable: (info.download_options as Dict | undefined)?.enable === true,
      paragraphs: [...paragraphs.values()],
    };
  }
}
