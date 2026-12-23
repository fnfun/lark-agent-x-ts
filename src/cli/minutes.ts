import { LarkAuth } from '../auth.js';
import { Minutes } from '../domains/minutes.js';
import { WebSession } from '../web.js';
import { type Command, type CommandGroup, err, out } from './common.js';
import { errorText, printJson, shortTime } from './format.js';

/** Milliseconds → `m:ss`, or `h:mm:ss` from one hour on. */
function clock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const [h, m, sec] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  const ss = String(sec).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const fetch: Command = {
  name: 'fetch',
  help: '读取整篇妙记的识别文字(每段带时间点和说话人)',
  access: 'minutes.fetch',
  positionals: [{ name: 'minutes', help: '妙记链接或 token' }],
  options: [{ name: 'json', kind: 'flag' }],
  async run(a) {
    try {
      const t = await new Minutes(new WebSession(new LarkAuth())).transcript(String(a.minutes));
      if (a.json) {
        printJson(t);
        return 0;
      }
      out(`# ${t.title}`);
      out(`开始 ${shortTime(t.startTime / 1000)},时长 ${clock(t.durationMs)}`);
      if (!t.exportable) out('注意: 妙记所有者没有开放导出,只摘要点,不要整段转贴');
      out('');
      if (!t.paragraphs.length) out('(没有识别文字)');
      for (const p of t.paragraphs)
        out(`[${clock(p.startMs)}] ${p.speaker || '未知说话人'}: ${p.text}`);
      return 0;
    } catch (e) {
      err(errorText(e));
      return 1;
    }
  },
};

export const minutesGroup: CommandGroup = {
  name: 'minutes',
  help: '妙记: 读取会议的识别文字',
  subcommands: [fetch],
};
