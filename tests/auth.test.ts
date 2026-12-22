import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AuthExpired, LarkAuth } from '../src/auth.js';
import { NetworkError } from '../src/http.js';

const realFetch = globalThis.fetch;
let dir = '';
let calls = 0;

/** Answers the ticket endpoint with the given replies in order, repeating the last one. */
function serve(...replies: (() => Response)[]): void {
  globalThis.fetch = (async () => {
    const reply = replies[Math.min(calls++, replies.length - 1)] as () => Response;
    return reply();
  }) as unknown as typeof fetch;
}
const timeout = (): Response => {
  throw new DOMException('timed out', 'TimeoutError');
};
const ticket = () => Response.json({ ticket: 'T' });

function newAuth(): LarkAuth {
  const auth = new LarkAuth(join(dir, 'credentials.json'));
  auth.cookies = { session: 's' };
  return auth;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'larkx-auth-'));
  calls = 0;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  rmSync(dir, { recursive: true, force: true });
});

describe('登录校验区分网络问题和凭证失效', () => {
  test('偶发超时重试一次就通过', async () => {
    serve(timeout, ticket);
    await newAuth().requireValid();
    serve(timeout, ticket);
    calls = 0;
    expect(await newAuth().getTicket()).toBe('T');
  });

  test('一直连不上、服务端 5xx、响应不是 JSON 都算网络问题，不能让人重新登录', async () => {
    const down = () => Response.json({ message: 'busy' }, { status: 503 });
    for (const reply of [timeout, down, () => new Response('<html>')]) {
      serve(reply);
      const e = await newAuth()
        .requireValid()
        .catch((x) => x);
      expect(e).toBeInstanceOf(NetworkError);
      expect(e).not.toBeInstanceOf(AuthExpired);
    }
  });

  test('服务端拒发 ticket 才算凭证失效，且不重试', async () => {
    serve(() => Response.json({ message: 'no session' }));
    await expect(newAuth().requireValid()).rejects.toBeInstanceOf(AuthExpired);
    expect(calls).toBe(1);
  });

  test('刚登录就连不上时，新凭证照样留下', async () => {
    serve(timeout);
    await expect(newAuth().importCookieString('session=fresh')).rejects.toBeInstanceOf(
      NetworkError,
    );
    expect(new LarkAuth(join(dir, 'credentials.json')).cookies.session).toBe('fresh');
  });
});
