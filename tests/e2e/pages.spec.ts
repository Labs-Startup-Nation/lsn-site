import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { LINKEDIN_URL, CONTACT_EMAIL } from '../../src/data/site';
import { TEAM } from '../../src/data/team';
import { PAGES, latestIssue } from './paths';

test('home shows the latest issue automatically', async ({ page }) => {
  await page.goto('/en/');
  const latest = latestIssue();
  await expect(page.locator('.home-tops .top-story h3')).toHaveText(latest.topStories.map((s: { title: string }) => s.title));
  await expect(page.locator('.number-card strong')).toHaveText(latest.number.value);
  expect(readFileSync('src/pages/[lang]/index.astro', 'utf8')).not.toContain(latest.topStories[0].title);
});

test('home in French', async ({ page }) => {
  await page.goto('/fr/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('construisent avec');
  await expect(page.getByRole('link', { name: 'Proposer un projet' }).first()).toBeVisible();
});

test('projects: published projects and hackathon format', async ({ page }) => {
  await page.goto('/en/projects');
  await expect(page.getByText('No projects published yet')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 3, name: /Épinard/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Try it' }).first()).toHaveAttribute('href', 'https://matcha-map-zeta.vercel.app');
  await expect(page.locator('.fact strong')).toHaveText(['1 day', '~5', '€0', 'Free', 'Jury']);
});

test('about: team section only with consenting members', async ({ page }) => {
  await page.goto('/en/about');
  await expect(page.getByRole('heading', { name: 'The team' })).toHaveCount(TEAM.length > 0 ? 1 : 0);
});

test('join: real contact links, or none', async ({ page }) => {
  await page.goto('/en/join');
  const linkedin = page.locator('a[href*="linkedin.com"]');
  if (LINKEDIN_URL) await expect(linkedin.first()).toHaveAttribute('href', LINKEDIN_URL);
  else await expect(linkedin).toHaveCount(0);
  const mail = page.locator('a[href^="mailto:"]');
  if (CONTACT_EMAIL) await expect(mail.first()).toHaveAttribute('href', `mailto:${CONTACT_EMAIL}`);
  else await expect(mail).toHaveCount(0);
});

test('no mockup leftovers on any page', async ({ page }) => {
  for (const lang of ['en', 'fr']) {
    for (const path of PAGES) {
      await page.goto(`/${lang}${path}`);
      const body = await page.locator('body').innerText();
      for (const s of ['À compléter', 'Maquette', 'Preview only', 'TODO', 'Lorem']) expect(body, `${lang}${path}`).not.toContain(s);
      await expect(page.locator('.todo')).toHaveCount(0);
    }
  }
});
