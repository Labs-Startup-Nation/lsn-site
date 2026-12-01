import { describe, expect, test } from 'vitest';
import { pingSupabase } from '../../scripts/keep-alive.mjs';

const URL = 'https://abcd.supabase.co';
const KEY = 'sb_publishable_secretish';

function fakeFetch(response: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return response();
  }) as unknown as typeof fetch;
  return { fn, calls };
}

async function errorOf(p: Promise<unknown>): Promise<Error> {
  try { await p; } catch (e) { return e as Error; }
  throw new Error('expected a rejection');
}

describe('pingSupabase', () => {
  test('posts to the rpc endpoint with the key', async () => {
    const f = fakeFetch(() => new Response('true', { status: 200 }));
    await pingSupabase(URL, KEY, f.fn);
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url).toBe('https://abcd.supabase.co/rest/v1/rpc/keep_alive');
    expect(f.calls[0].init.method).toBe('POST');
    const headers = new Headers(f.calls[0].init.headers);
    expect(headers.get('apikey')).toBe(KEY);
    expect(headers.get('Authorization')).toBe(`Bearer ${KEY}`);
  });

  test('tolerates a trailing slash in the url', async () => {
    const f = fakeFetch(() => new Response('true', { status: 200 }));
    await pingSupabase(URL + '/', KEY, f.fn);
    expect(f.calls[0].url).toBe('https://abcd.supabase.co/rest/v1/rpc/keep_alive');
  });

  test('throws with the status when the project is paused', async () => {
    const f = fakeFetch(() => new Response('paused', { status: 540 }));
    const err = await errorOf(pingSupabase(URL, KEY, f.fn));
    expect(err.message).toContain('540');
    expect(err.message).toContain('Restore');
    expect(err.message).not.toContain(KEY);
  });

  test('throws when the body is not true', async () => {
    const f = fakeFetch(() => new Response('false', { status: 200 }));
    await expect(pingSupabase(URL, KEY, f.fn)).rejects.toThrow();
  });

  test('throws on network error without leaking the key', async () => {
    const f = fakeFetch(() => { throw new TypeError(`fetch failed for ${KEY}`); });
    const err = await errorOf(pingSupabase(URL, KEY, f.fn));
    expect(err.message).not.toContain(KEY);
  });
});
