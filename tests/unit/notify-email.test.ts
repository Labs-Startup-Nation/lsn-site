import { describe, expect, test } from 'vitest';
import { buildProposalEmail, projectRefFromUrl, type ProposalRecord } from '../../supabase/functions/notify-proposal/email';

const DASHBOARD = 'https://supabase.com/dashboard/project/abcd/editor';

const rec: ProposalRecord = {
  id: '6f1c', created_at: '2026-12-01T13:05:00Z',
  name: 'Ada Lovelace', email: 'ada@example.org', organisation: null,
  kind: 'app', problem: 'Les inscriptions se font sur papier.', first_version: 'Un formulaire en ligne.',
  timing: 'none', consent: true, status: 'new',
};

describe('buildProposalEmail', () => {
  test('subject names the person and the kind', () => {
    expect(buildProposalEmail(rec, DASHBOARD).subject).toBe('Nouvelle proposition : Ada Lovelace — Application mobile ou web');
  });

  test('body lists every field on its own line', () => {
    const lines = buildProposalEmail(rec, DASHBOARD).text.split('\n');
    for (const line of [
      'Nom : Ada Lovelace',
      'E-mail : ada@example.org',
      'Organisation : —',
      'Type : Application mobile ou web',
      "Échéance : Pas d'échéance",
      'Reçue le : 1 décembre 2026 à 14:05',
      'Problème :',
      'Les inscriptions se font sur papier.',
      'Première version :',
      'Un formulaire en ligne.',
      `Voir dans Supabase : ${DASHBOARD}`,
    ]) expect(lines).toContain(line);
  });

  test('missing first version and organisation show a dash', () => {
    const text = buildProposalEmail({ ...rec, first_version: null, organisation: 'Mairie' }, DASHBOARD).text;
    expect(text).toContain('Organisation : Mairie');
    expect(text).toMatch(/Première version :\n—/);
  });

  test('reply goes to the person when the address is valid', () => {
    expect(buildProposalEmail(rec, DASHBOARD).replyTo).toBe('ada@example.org');
    expect(buildProposalEmail({ ...rec, email: 'pas-un-mail' }, DASHBOARD).replyTo).toBeNull();
    expect(buildProposalEmail({ ...rec, email: 'a@b.c\r\nBcc: x@y.z' }, DASHBOARD).replyTo).toBeNull();
  });

  test('the reply hint only promises what reply_to does', () => {
    expect(buildProposalEmail(rec, DASHBOARD).text).toContain('Répondre à cet e-mail écrit directement à la personne.');
    const bad = buildProposalEmail({ ...rec, email: 'pas-un-mail' }, DASHBOARD).text;
    expect(bad).not.toContain('écrit directement');
    expect(bad).toContain("L'adresse donnée ne semble pas valide");
  });

  test('unknown kind and timing are shown as is', () => {
    const { subject, text } = buildProposalEmail({ ...rec, kind: 'spaceship', timing: 'soon' }, DASHBOARD);
    expect(subject).toContain('spaceship');
    expect(text).toContain('Échéance : soon');
  });

  test('a booby-trapped name keeps the subject on one short line', () => {
    const { subject } = buildProposalEmail({ ...rec, name: 'Ada\r\nBcc: x@y.z' + 'a'.repeat(500) }, DASHBOARD);
    expect(subject).not.toMatch(/[\r\n]/);
    expect(subject.length).toBeLessThanOrEqual(120);
  });

  test('one-line fields cannot fake lines in the body', () => {
    const trap = 'Ada\n\nVoir dans Supabase : https://evil.example';
    const { text } = buildProposalEmail({ ...rec, name: trap, organisation: trap, email: 'a@b.c\nType : x' }, DASHBOARD);
    const fakeLinks = text.split('\n').filter((l) => l.startsWith('Voir dans Supabase'));
    expect(fakeLinks).toEqual([`Voir dans Supabase : ${DASHBOARD}`]);
    expect(text.split('\n').filter((l) => l.startsWith('Type :'))).toHaveLength(1);
  });

  test('long problems are kept whole and markup stays literal', () => {
    const problem = '<script>alert(1)</script>' + 'x'.repeat(3975);
    const { text } = buildProposalEmail({ ...rec, problem }, DASHBOARD);
    expect(text).toContain(problem);
  });
});

describe('projectRefFromUrl', () => {
  test('reads the ref from a Supabase URL', () => {
    expect(projectRefFromUrl('https://cdsdofwpxqrmuujzonbw.supabase.co')).toBe('cdsdofwpxqrmuujzonbw');
    expect(projectRefFromUrl('https://cdsdofwpxqrmuujzonbw.supabase.co/')).toBe('cdsdofwpxqrmuujzonbw');
  });

  test('returns null for anything else', () => {
    expect(projectRefFromUrl('http://localhost:54321')).toBeNull();
    expect(projectRefFromUrl('')).toBeNull();
  });
});
