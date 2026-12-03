import { test, expect, type Page } from '@playwright/test';
import { routeEvents } from './helpers/data-route';

// Fixture events injected over the event data, so these tests never depend on how many
// citations a real record happens to have. Ids can't clash with real ones.
const SHORT = 'fx-short-sources'; // 3 distinct cites: at the threshold, stays open
const LONG = 'fx-long-sources'; // 6 distinct cites: collapses
const c = (n: number) => [{ source: 'wikidata', locator: `Q1 P${n}` }];

async function open(page: Page, id: string) {
  await routeEvents(page, async (route) => {
    const res = await route.fetch();
    const events = await res.json();
    const tpl = events.find((e: { id: string }) => e.id === 'omaha-beach');
    const fx = (fid: string, cites: number[][]) => ({
      ...tpl, id: fid, name: fid, parent: undefined, children: undefined, images: undefined,
      facts: cites.slice(3).map((k, i) => ({ ...tpl.facts?.[0], label: `Fact ${i}`, cite: k.map(c).flat() })),
      participants: undefined, modern: undefined, zoom: { min: 4 },
      time: { ...tpl.time, cite: c(cites[0][0]) }, summary: { ...tpl.summary, cite: c(cites[1][0]) },
      geometry: { ...tpl.geometry, cite: c(cites[2][0]) },
    });
    await route.fulfill({ response: res, json: [...events, fx(SHORT, [[1], [2], [3]]), fx(LONG, [[1], [2], [3], [4], [5], [6]])] });
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __mapReady?: boolean }).__mapReady === true, null, { timeout: 15_000 });
  await page.evaluate((x) => (window as unknown as { __selectEvent?: (id: string) => void }).__selectEvent?.(x), id);
  const panel = page.getByTestId('event-panel');
  await expect(panel).toBeVisible();
  return panel;
}

test('long source list starts collapsed and toggles with the keyboard', async ({ page }) => {
  const panel = await open(page, LONG);
  const toggle = panel.getByRole('button', { name: /^Sources \(\d+\)$/ });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  const n = Number((await toggle.textContent())!.match(/\((\d+)\)/)![1]);
  expect(n).toBe(6);
  await expect(panel.locator('.citation-list')).toBeHidden();

  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.locator('.citation-list li')).toHaveCount(n);
  await expect(panel.locator('.citation-list li').first()).toBeVisible();

  await page.keyboard.press('Space');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(panel.locator('.citation-list')).toBeHidden();
});

test('clicking a citation marker expands the list and scrolls to the entry', async ({ page }) => {
  const panel = await open(page, LONG);
  const toggle = panel.getByRole('button', { name: /^Sources \(\d+\)$/ });
  const n = Number((await toggle.textContent())!.match(/\((\d+)\)/)![1]);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');

  await panel.locator('.cites a', { hasText: `[${n}]` }).first().click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const entry = panel.locator(`#cite-${n}`);
  await expect(entry).toBeInViewport();
  await expect(entry).toBeFocused();
});

test('source list collapses again after visiting another event and coming back', async ({ page }) => {
  const panel = await open(page, LONG);
  const toggle = panel.getByRole('button', { name: /^Sources \(\d+\)$/ });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const select = (id: string) => page.evaluate((x) => (window as unknown as { __selectEvent?: (id: string) => void }).__selectEvent?.(x), id);
  await select(SHORT);
  await expect(panel.getByRole('heading', { name: 'Sources', exact: true })).toBeVisible();
  await select(LONG);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(panel.locator('.citation-list')).toBeHidden();
});

test('short source list stays open with no toggle', async ({ page }) => {
  const panel = await open(page, SHORT);
  await expect(panel.getByRole('heading', { name: 'Sources', exact: true })).toBeVisible();
  await expect(panel.locator('.disclosure')).toHaveCount(0);
  await expect(panel.locator('.citation-list li').first()).toBeVisible();
});

test('source register in the about dialog is collapsible', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sources & method' }).click();
  const dialog = page.getByRole('dialog', { name: 'Sources and method' });
  const toggle = dialog.getByRole('button', { name: /^Source register \(\d+\)$/ });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.locator('ul.sources')).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog.locator('ul.sources li').first()).toBeVisible();
});
