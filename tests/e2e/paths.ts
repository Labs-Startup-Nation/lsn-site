export const PAGES = ['/', '/tech-watch', '/propose', '/projects', '/about', '/join', '/legal', '/privacy'] as const;
export const NAV_PATHS = ['/tech-watch', '/propose', '/projects', '/about', '/join'] as const;

import { readdirSync, readFileSync } from 'node:fs';

/** The newest real issue: the site shows it as "latest", so tests must not hard-code a date. */
export function latestIssue() {
  const file = readdirSync('src/content/issues').filter((f) => f.endsWith('.json')).sort().at(-1)!;
  return JSON.parse(readFileSync(`src/content/issues/${file}`, 'utf8'));
}
