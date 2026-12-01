import { beforeAll, describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

// Same prelude as proposals-rls.test.ts: what Supabase sets up before migrations.
const SUPABASE_PRELUDE = `
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
`;

let db: PGlite;

async function asAnon<T>(fn: () => Promise<T>): Promise<T> {
  await db.exec('set role anon');
  try { return await fn(); } finally { await db.exec('reset role'); }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_PRELUDE);
  await db.exec(readFileSync('supabase/migrations/001_proposals.sql', 'utf8'));
  await db.exec(readFileSync('supabase/migrations/002_keep_alive.sql', 'utf8'));
});

describe('keep_alive()', () => {
  test('anon can call keep_alive', async () => {
    const { rows } = await asAnon(() => db.query('select public.keep_alive() as ok'));
    expect(rows).toEqual([{ ok: true }]);
  });

  test('anon still cannot read proposals', async () => {
    const visible = await asAnon(async () => {
      try { return (await db.query('select * from public.proposals')).rows; } catch { return []; }
    });
    expect(visible).toEqual([]);
  });
});
