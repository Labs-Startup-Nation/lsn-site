import { describe, expect, test } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { cmsMismatches, isoWeek, type CmsField } from '../../src/lib/cms-fit';
import { issueSchema } from '../../src/lib/issue-schema';

const config = parse(readFileSync('.pages.yml', 'utf8'));
const issueFields: CmsField[] = config.content.find((c: { name: string }) => c.name === 'issues').fields;
const fixture = JSON.parse(readFileSync('tests/fixtures/issues/2026-01-05.json', 'utf8'));

describe('cmsMismatches', () => {
  test('a valid issue fits the Pages CMS form', () => {
    expect(cmsMismatches(fixture, issueFields)).toEqual([]);
  });

  test('reports a key the form does not show', () => {
    const extra = { ...fixture, summary: 'hidden in the CMS' };
    expect(cmsMismatches(extra, issueFields)).toEqual(['summary: not a Pages CMS field']);
  });

  test('reports a nested unknown key with its path', () => {
    const issue = structuredClone(fixture);
    issue.sections[0].articles[0].image = 'x.png';
    expect(cmsMismatches(issue, issueFields)).toEqual(['sections[0].articles[0].image: not a Pages CMS field']);
  });

  test('reports a select value the form does not offer', () => {
    const issue = structuredClone(fixture);
    issue.sections[0].id = 'top-stories';
    expect(cmsMismatches(issue, issueFields)).toEqual([
      'sections[0].id: "top-stories" is not one of market, jobs, ai-tools, dev-tools, paris, rules',
    ]);
  });

  test('reports a list with too many entries', () => {
    const issue = structuredClone(fixture);
    issue.topStories = [0, 1, 2, 3].map(() => fixture.topStories[0]);
    expect(cmsMismatches(issue, issueFields)).toEqual(['topStories: 4 entries, the form allows at most 3']);
  });
});

describe('isoWeek', () => {
  test.each([
    ['2026-10-26', 44],
    ['2026-01-05', 2],
    ['2027-01-04', 1],
    ['2026-12-28', 53],
  ])('%s is week %i', (date, week) => {
    expect(isoWeek(date)).toBe(week);
  });
});

// Every published issue, including the ones the weekly routine writes, must open cleanly in Pages CMS.
describe.each(readdirSync('src/content/issues').filter((f) => f.endsWith('.json')))('src/content/issues/%s', (file) => {
  const issue = JSON.parse(readFileSync(`src/content/issues/${file}`, 'utf8'));

  test('matches the site schema', () => {
    expect(issueSchema.safeParse(issue).error?.issues ?? []).toEqual([]);
  });

  test('fits the Pages CMS form', () => {
    expect(cmsMismatches(issue, issueFields)).toEqual([]);
  });

  test('week is the ISO week of the date', () => {
    expect(issue.week).toBe(isoWeek(issue.date));
  });
});
