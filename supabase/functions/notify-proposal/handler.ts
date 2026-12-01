// Called by a Supabase Database Webhook after each INSERT into public.proposals.
// Checks the shared secret, then sends the plain-text alert through Resend.
// The proposal is already saved when this runs: a failure here only means a missing email.
import { buildProposalEmail, projectRefFromUrl, type ProposalRecord } from './email.ts';

export interface NotifyEnv {
  resendApiKey: string;
  webhookSecret: string;
  to: string;
  from: string;
  supabaseUrl: string;
}

const RESEND_URL = 'https://api.resend.com/emails';
const RESEND_TIMEOUT_MS = 10_000;

const reply = (status: number, message: string) =>
  new Response(JSON.stringify({ message }), { status, headers: { 'Content-Type': 'application/json' } });

/** Compares two strings without returning early on the first difference. */
function sameSecret(given: string, expected: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

function isProposalRecord(value: unknown): value is ProposalRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  return ['id', 'created_at', 'name', 'email', 'kind', 'problem', 'timing'].every((k) => typeof r[k] === 'string');
}

export async function handleWebhook(req: Request, env: NotifyEnv, fetchFn: typeof fetch = fetch): Promise<Response> {
  if (req.method !== 'POST') return reply(405, 'Method not allowed');

  if (!env.resendApiKey || !env.webhookSecret) {
    console.error('notify-proposal: RESEND_API_KEY or WEBHOOK_SECRET is not set');
    return reply(500, 'Not configured');
  }

  if (!sameSecret(req.headers.get('x-webhook-secret') ?? '', env.webhookSecret)) return reply(401, 'Unauthorized');

  let payload: { type?: unknown; table?: unknown; record?: unknown };
  try {
    payload = await req.json();
  } catch {
    return reply(400, 'Body is not JSON');
  }
  if (!payload || payload.type !== 'INSERT' || payload.table !== 'proposals' || !isProposalRecord(payload.record)) {
    return reply(400, 'Not an INSERT on proposals');
  }

  const ref = projectRefFromUrl(env.supabaseUrl);
  const dashboardUrl = ref ? `https://supabase.com/dashboard/project/${ref}/editor` : 'https://supabase.com/dashboard';
  const { subject, text, replyTo } = buildProposalEmail(payload.record, dashboardUrl);

  try {
    const res = await fetchFn(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.from, to: [env.to], subject, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      console.error(`notify-proposal: Resend answered HTTP ${res.status} ${detail}`);
      return reply(502, 'Email not sent');
    }
  } catch (err) {
    console.error(`notify-proposal: Resend unreachable (${err instanceof Error ? err.name : 'Error'})`);
    return reply(502, 'Email not sent');
  }

  return reply(200, 'Email sent');
}
