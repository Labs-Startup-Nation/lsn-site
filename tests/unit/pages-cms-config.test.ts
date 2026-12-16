import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { z } from 'astro/zod';
import { ACCENTS, issueSchema } from '../../src/lib/issue-schema';

// Pages CMS (app.pagescms.org) writes the Tech Watch files from .pages.yml.
// These tests keep its form in step with the zod schema the build enforces.

type Field = {
  name: string; type: string; required?: boolean; list?: boolean | object;
  fields?: Field[]; options?: Record<string, unknown>; pattern?: { regex: string; message?: string };
  description?: string; default?: unknown;
};
type Tree = { [key: string]: Tree | true };

const config = parse(readFileSync('.pages.yml', 'utf8'));
const issues = config.content.find((c: { name: string }) => c.name === 'issues');
const projects = config.content.find((c: { name: string }) => c.name === 'projects');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySchema = any;
function unwrap(s: AnySchema): { schema: AnySchema; optional: boolean } {
  let optional = false;
  for (;;) {
    const t = s.def.type;
    if (t === 'optional') { optional = true; s = s.def.innerType; }
    else if (t === 'array') s = s.def.element;
    // z.preprocess(fn, schema) is a pipe from a transform into the real schema.
    else if (t === 'pipe') s = s.def.in.def.type === 'transform' ? s.def.out : s.def.in;
    else return { schema: s, optional };
  }
}

function zodTree(obj: AnySchema): Tree {
  const out: Tree = {};
  for (const [key, value] of Object.entries(obj.shape)) {
    const { schema } = unwrap(value);
    out[key] = schema.def.type === 'object' ? zodTree(schema) : true;
  }
  return out;
}

function cmsTree(fields: Field[]): Tree {
  const out: Tree = {};
  for (const f of fields) out[f.name] = f.type === 'object' ? cmsTree(f.fields ?? []) : true;
  return out;
}

function eachPair(fields: Field[], obj: AnySchema, visit: (f: Field, s: AnySchema, optional: boolean, path: string) => void, path = '') {
  for (const f of fields) {
    const { schema, optional } = unwrap(obj.shape[f.name]);
    visit(f, schema, optional, path + f.name);
    if (f.type === 'object') eachPair(f.fields ?? [], schema, visit, path + f.name + '.');
  }
}

function allFields(fields: Field[]): Field[] {
  return fields.flatMap((f) => [f, ...allFields(f.fields ?? [])]);
}

describe('.pages.yml — Tech Watch issues', () => {
  test('fields mirror the issue schema', () => {
    expect(cmsTree(issues.fields)).toEqual(zodTree(issueSchema));
  });

  // Lists are bounded by list.min/max (next test), never `required`: the schema allows an empty
  // agenda or lexicon, and Pages CMS does not document what `required` means on a list.
  test('required matches the schema', () => {
    eachPair(issues.fields, issueSchema, (f, _s, optional, path) => {
      const expected = f.list ? false : !optional;
      expect({ path, required: f.required === true }).toEqual({ path, required: expected });
    });
  });

  test('lists match the schema arrays and their bounds', () => {
    const arrays: Record<string, unknown> = {};
    const walk = (obj: AnySchema, path = '') => {
      for (const [key, value] of Object.entries(obj.shape) as [string, AnySchema][]) {
        let s = value.def.type === 'optional' ? value.def.innerType : value;
        if (s.def.type === 'array') {
          arrays[path + key] = { min: s.def.checks?.find((c: AnySchema) => c._zod.def.check === 'min_length')?._zod.def.minimum,
            max: s.def.checks?.find((c: AnySchema) => c._zod.def.check === 'max_length')?._zod.def.maximum };
          s = s.def.element;
        }
        if (s.def.type === 'object') walk(s, path + key + '.');
      }
    };
    walk(issueSchema);
    const lists: Record<string, unknown> = {};
    const visit = (fields: Field[], path = '') => {
      for (const f of fields) {
        if (f.list) {
          const l = typeof f.list === 'object' ? (f.list as { min?: number; max?: number }) : {};
          lists[path + f.name] = { min: l.min, max: l.max };
        }
        if (f.fields) visit(f.fields, path + f.name + '.');
      }
    };
    visit(issues.fields);
    expect(lists).toEqual(arrays);
  });

  test('file name and format are safe', () => {
    expect(issues.type).toBe('collection');
    expect(issues.path).toBe('src/content/issues');
    expect(issues.format).toBe('json');
    expect(issues.filename).toBe('{fields.date}.json');
    const date = issues.fields.find((f: Field) => f.name === 'date');
    expect(date.type).toBe('date');
    expect(date.options.format).toBe('yyyy-MM-dd');
    expect(config.settings.content.merge).toBe(true);
  });

  test('every url field requires https', () => {
    const urls = allFields(issues.fields).filter((f) => f.name === 'url');
    expect(urls.length).toBe(5);
    for (const f of urls) {
      expect(f.type).toBe('string');
      const re = new RegExp(f.pattern!.regex);
      expect(re.test('https://a.b')).toBe(true);
      expect(re.test('http://a.b')).toBe(false);
    }
  });

  test('pdf media maps public/pdf to /pdf', () => {
    const media = config.media.find((m: { name: string }) => m.name === 'pdf');
    expect(media).toMatchObject({ input: 'public/pdf', output: '/pdf', extensions: ['pdf'] });
    const pdf = issues.fields.find((f: Field) => f.name === 'pdf');
    expect(pdf.type).toBe('file');
    expect(pdf.options.media).toBe('pdf');
    expect(pdf.description).toContain('AAAA-MM-JJ.pdf');
    expect(issueSchema.shape.pdf.safeParse('/pdf/2026-11-02.pdf').success).toBe(true);
    expect(issueSchema.shape.pdf.safeParse('/pdf/Carrousel S45.pdf').success).toBe(false);
  });

  test('section ids and accents match the schema', () => {
    const sections = issues.fields.find((f: Field) => f.name === 'sections');
    const id = sections.fields.find((f: Field) => f.name === 'id');
    const accent = sections.fields.find((f: Field) => f.name === 'accent');
    expect(id.type).toBe('select');
    expect(id.options.values).toEqual(['market', 'jobs', 'ai-tools', 'dev-tools', 'paris', 'rules']);
    expect(accent.type).toBe('select');
    expect(accent.options.values).toEqual([...ACCENTS]);
  });

  test('default sections parse', () => {
    const sections = issues.fields.find((f: Field) => f.name === 'sections');
    expect(sections.default).toHaveLength(6);
    expect(issueSchema.shape.sections.safeParse(sections.default).success).toBe(true);
  });

  test('week is bounded like the schema', () => {
    const week = issues.fields.find((f: Field) => f.name === 'week');
    expect(week.type).toBe('number');
    expect(week.options).toMatchObject({ min: 1, max: 53 });
  });
});

describe('.pages.yml — projects', () => {
  const projectSchema = z.object({
    name: z.string(), kind: z.enum(['hackathon', 'proposed', 'side']), date: z.string(),
    pitch: z.string(), pitchFr: z.string().optional(), team: z.array(z.string()), tools: z.array(z.string()), url: z.string().optional(),
  });

  test('fields mirror the projects collection', () => {
    expect(projects.path).toBe('src/content/projects');
    expect(projects.format).toBe('json');
    expect(cmsTree(projects.fields)).toEqual(zodTree(projectSchema));
    const kind = projects.fields.find((f: Field) => f.name === 'kind');
    expect(kind.options.values).toEqual(['hackathon', 'proposed', 'side']);
    const content = readFileSync('src/content.config.ts', 'utf8');
    for (const key of Object.keys(projectSchema.shape)) expect(content).toContain(`${key}:`);
  });
});
