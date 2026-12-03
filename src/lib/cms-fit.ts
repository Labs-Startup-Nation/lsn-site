// Checks that a content file can be opened and saved in Pages CMS without losing anything:
// every key is a field of the form (.pages.yml), select values are among its options and lists
// respect their min/max. The site schema (issue-schema.ts) checks the content itself.

export interface CmsField {
  name: string;
  type: string;
  list?: boolean | { min?: number; max?: number };
  fields?: CmsField[];
  options?: { values?: string[] };
}

function checkValue(value: unknown, field: CmsField, path: string, out: string[]): void {
  if (field.type === 'object' && field.fields && value && typeof value === 'object' && !Array.isArray(value)) {
    checkObject(value as Record<string, unknown>, field.fields, path, out);
  } else if (field.type === 'select' && field.options?.values && !field.options.values.includes(String(value))) {
    out.push(`${path}: ${JSON.stringify(value)} is not one of ${field.options.values.join(', ')}`);
  }
}

function checkObject(obj: Record<string, unknown>, fields: CmsField[], prefix: string, out: string[]): void {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const field = fields.find((f) => f.name === key);
    if (!field) {
      out.push(`${path}: not a Pages CMS field`);
      continue;
    }
    if (field.list) {
      if (!Array.isArray(value)) {
        out.push(`${path}: the form expects a list`);
        continue;
      }
      const { min, max } = typeof field.list === 'object' ? field.list : {};
      if (max !== undefined && value.length > max) out.push(`${path}: ${value.length} entries, the form allows at most ${max}`);
      if (min !== undefined && value.length < min) out.push(`${path}: ${value.length} entries, the form needs at least ${min}`);
      value.forEach((item, i) => checkValue(item, field, `${path}[${i}]`, out));
    } else {
      checkValue(value, field, path, out);
    }
  }
}

/** Every reason this value would not round-trip through the Pages CMS form; empty when it fits. */
export function cmsMismatches(value: Record<string, unknown>, fields: CmsField[]): string[] {
  const out: string[] = [];
  checkObject(value, fields, '', out);
  return out;
}

/** ISO 8601 week number of a YYYY-MM-DD date. */
export function isoWeek(date: string): number {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7)); // Thursday of the same week
  const jan1 = Date.UTC(d.getUTCFullYear(), 0, 1);
  return 1 + Math.floor((d.getTime() - jan1) / 86_400_000 / 7);
}
