// Builds the plain-text alert sent to the team for each new proposal.
// No Deno or Node API here: imported by the Edge Function (Deno) and by the tests (Node).

export type ProposalRecord = {
  id: string;
  created_at: string;
  name: string;
  email: string;
  organisation: string | null;
  kind: string;
  problem: string;
  first_version: string | null;
  timing: string;
  consent: boolean;
  status: string;
};

const KIND_LABELS: Record<string, string> = {
  app: 'Application mobile ou web',
  site: 'Site web',
  tool: 'Outil interne',
  automation: 'Automatisation',
  other: 'Je ne sais pas encore',
};

const TIMING_LABELS: Record<string, string> = {
  none: "Pas d'échéance",
  month: "D'ici un mois",
  quarter: "D'ici trois mois",
  fixed: 'Date précise',
};

const SUBJECT_MAX = 120;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const orDash = (s: string | null) => (s && s.trim() ? s : '—');

function formatReceived(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' })
    .format(date)
    .replace(/,\s*/, ' à ')
    .replace(/ à à /, ' à ');
}

export function buildProposalEmail(
  record: ProposalRecord,
  dashboardUrl: string,
): { subject: string; text: string; replyTo: string | null } {
  const kind = KIND_LABELS[record.kind] ?? record.kind;
  const timing = TIMING_LABELS[record.timing] ?? record.timing;

  const prefix = 'Nouvelle proposition : ';
  const suffix = ` — ${oneLine(kind)}`;
  let name = oneLine(record.name);
  const room = SUBJECT_MAX - prefix.length - suffix.length;
  if (name.length > room) name = name.slice(0, Math.max(0, room - 1)) + '…';
  const subject = (prefix + name + suffix).slice(0, SUBJECT_MAX);

  const lines = [
    'Une nouvelle proposition de projet est arrivée depuis le site.',
    '',
    // One-line fields are flattened so visitor text cannot fake the lines below.
    `Nom : ${oneLine(record.name)}`,
    `E-mail : ${oneLine(record.email)}`,
    `Organisation : ${orDash(record.organisation && oneLine(record.organisation))}`,
    `Type : ${kind}`,
    `Échéance : ${timing}`,
    `Reçue le : ${formatReceived(record.created_at)}`,
    '',
    'Problème :',
    record.problem,
    '',
    'Première version :',
    orDash(record.first_version),
    '',
    `Voir dans Supabase : ${dashboardUrl}`,
  ];

  const email = record.email.trim();
  const replyTo = EMAIL_RE.test(email) && email === record.email ? email : null;
  lines.push(
    '',
    replyTo
      ? 'Répondre à cet e-mail écrit directement à la personne.'
      : "L'adresse donnée ne semble pas valide : vérifier avant de répondre.",
  );
  const text = lines.join('\n');

  return { subject, text, replyTo };
}

export function projectRefFromUrl(supabaseUrl: string): string | null {
  const match = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/.exec(supabaseUrl.trim());
  return match ? match[1] : null;
}
