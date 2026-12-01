import { afterEach, describe, expect, test, vi } from 'vitest';
import { handleWebhook, type NotifyEnv } from '../../supabase/functions/notify-proposal/handler';

const env: NotifyEnv = {
  resendApiKey: 're_test',
  webhookSecret: 's3cret',
  to: 'labsstartupnation@gmail.com',
  from: 'LSN <onboarding@resend.dev>',
  supabaseUrl: 'https://abcd.supabase.co',
};

const record = {
  id: '6f1c', created_at: '2026-12-01T13:05:00Z', name: 'Ada Lovelace', email: 'ada@example.org',
  organisation: null, kind: 'app', problem: 'A problem.', first_version: null, timing: 'none',
  consent: true, status: 'new',
};

const insertPayload = { type: 'INSERT', table: 'proposals', schema: 'public', record, old_record: null };

function request(body: unknown, { secret = 's3cret' as string | null, method = 'POST' } = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (secret !== null) headers['x-webhook-secret'] = secret;
  return new Request('https://abcd.supabase.co/functions/v1/notify-proposal', {
    method,
    headers,
    body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function fakeFetch(respond: () => Response | Promise<Response> = () => new Response('{"id":"x"}', { status: 200 })) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return respond();
  }) as unknown as typeof fetch;
  return { fn, calls };
}

afterEach(() => vi.restoreAllMocks());

describe('handleWebhook', () => {
  test('sends one email for an INSERT on proposals', async () => {
    const f = fakeFetch();
    const res = await handleWebhook(request(insertPayload), env, f.fn);
    expect(res.status).toBe(200);
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url).toBe('https://api.resend.com/emails');
    expect(new Headers(f.calls[0].init.headers).get('Authorization')).toBe('Bearer re_test');
    const body = JSON.parse(String(f.calls[0].init.body));
    expect(body.to).toEqual(['labsstartupnation@gmail.com']);
    expect(body.from).toBe('LSN <onboarding@resend.dev>');
    expect(body.reply_to).toBe('ada@example.org');
    expect(body.subject.startsWith('Nouvelle proposition : ')).toBe(true);
    expect(body.text).toContain('https://supabase.com/dashboard/project/abcd/editor');
    expect(body.html).toBeUndefined();
  });

  test('omits reply_to when the address is invalid', async () => {
    const f = fakeFetch();
    await handleWebhook(request({ ...insertPayload, record: { ...record, email: 'nope' } }), env, f.fn);
    expect(JSON.parse(String(f.calls[0].init.body))).not.toHaveProperty('reply_to');
  });

  test('rejects calls without the secret', async () => {
    const f = fakeFetch();
    expect((await handleWebhook(request(insertPayload, { secret: null }), env, f.fn)).status).toBe(401);
    expect(f.calls).toHaveLength(0);
  });

  test('rejects a wrong secret', async () => {
    const f = fakeFetch();
    expect((await handleWebhook(request(insertPayload, { secret: 's3cre' }), env, f.fn)).status).toBe(401);
    expect((await handleWebhook(request(insertPayload, { secret: 's3cretX' }), env, f.fn)).status).toBe(401);
    expect(f.calls).toHaveLength(0);
  });

  test('ignores other events', async () => {
    const f = fakeFetch();
    expect((await handleWebhook(request({ ...insertPayload, type: 'UPDATE' }), env, f.fn)).status).toBe(400);
    expect((await handleWebhook(request({ ...insertPayload, table: 'other' }), env, f.fn)).status).toBe(400);
    expect((await handleWebhook(request('not json'), env, f.fn)).status).toBe(400);
    expect((await handleWebhook(request({ ...insertPayload, record: null }), env, f.fn)).status).toBe(400);
    expect((await handleWebhook(request(null, { method: 'GET' }), env, f.fn)).status).toBe(405);
    expect(f.calls).toHaveLength(0);
  });

  test('handler returns 502 when Resend fails', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const refused = fakeFetch(() => new Response('{"message":"bad key"}', { status: 403 }));
    expect((await handleWebhook(request(insertPayload), env, refused.fn)).status).toBe(502);
    const down = fakeFetch(() => { throw new TypeError('network down'); });
    expect((await handleWebhook(request(insertPayload), env, down.fn)).status).toBe(502);
    expect(errors).toHaveBeenCalled();
    const logged = errors.mock.calls.flat().map(String).join(' ');
    expect(logged).toContain('403');
    expect(logged).not.toContain('re_test');
    expect(logged).not.toContain('s3cret');
  });

  test('refuses to run unconfigured', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = fakeFetch();
    expect((await handleWebhook(request(insertPayload), { ...env, resendApiKey: '' }, f.fn)).status).toBe(500);
    expect((await handleWebhook(request(insertPayload, { secret: '' }), { ...env, webhookSecret: '' }, f.fn)).status).toBe(500);
    expect(f.calls).toHaveLength(0);
  });
});
