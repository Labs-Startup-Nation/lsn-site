// Pings the Supabase project so it is never paused for inactivity (free plan: ~7 idle days).
// Run by .github/workflows/keep-alive.yml twice a week; a failure turns the run red and GitHub emails you.
import { pathToFileURL } from 'node:url';

const HINT = 'Is the project paused? Open the Supabase dashboard and click "Restore project".';

export async function pingSupabase(url, key, fetchFn = fetch) {
  const endpoint = `${url.replace(/\/+$/, '')}/rest/v1/rpc/keep_alive`;
  let res;
  try {
    res = await fetchFn(endpoint, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : 'Error';
    throw new Error(`Supabase did not answer (${name}). ${HINT}`);
  }
  const body = (await res.text()).trim();
  if (!res.ok) throw new Error(`Supabase answered HTTP ${res.status}. ${HINT}`);
  if (body !== 'true') throw new Error(`Unexpected answer from keep_alive (HTTP ${res.status}). Was 002_keep_alive.sql applied?`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_ANON_KEY: key } = process.env;
  if (!url || !key) {
    console.error('Set PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_ANON_KEY (GitHub → Settings → Secrets and variables → Actions → Variables).');
    process.exit(1);
  }
  try {
    await pingSupabase(url, key);
    console.log('Supabase is awake.');
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
}
