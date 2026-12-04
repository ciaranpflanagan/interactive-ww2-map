import { test, expect, type Page } from './helpers/base';

// CI runners can be slow to load the data and the map chunk; wait on the real conditions, with room to spare.
const SLOW = { timeout: 15_000 };

// A fixture change log, so the test never depends on the real git history.
const FIXTURE = { timezone: 'UTC', days: [
  { date: '2026-12-03', items: [{ sha: 'a', pr: 12, summary: 'Added a fixture change.' }, { sha: 'b', summary: 'Second change, no PR link.' }] },
  { date: '2026-11-30', items: [{ sha: 'c', pr: 5, summary: 'An older change.' }] },
] };
const route = (page: Page, status = 200) => page.route('**/data/changelog.json', (r) => status === 200 ? r.fulfill({ json: FIXTURE }) : r.fulfill({ status, body: 'no' }));

test('What\'s new lists days newest first, with PR links, and closes with Esc', async ({ page }) => {
  await route(page);
  await page.goto('/');
  // The app mirrors state into the URL only once the theatre data is in, so wait for that before clicking.
  await expect(page.getByTestId('scope')).toHaveText(/\d{4}/, SLOW);
  const btn = page.getByRole('button', { name: /What.s new/ });
  await btn.click();
  const dlg = page.getByRole('dialog', { name: "What's new" });
  await expect(dlg).toBeVisible(SLOW);
  await expect(page).toHaveURL(/view=changelog/, SLOW);
  const heads = dlg.getByRole('heading', { level: 3 });
  await expect(heads).toHaveText(['3 December 2026', '30 November 2026']);
  await expect(dlg.getByText('Added a fixture change.')).toBeVisible();
  await expect(dlg.getByRole('link', { name: /#12/ })).toHaveAttribute('href', /\/pull\/12$/);
  await expect(dlg.getByText('UTC')).toBeVisible();
  await page.screenshot({ path: 'test-results/changelog.png' });
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(page).not.toHaveURL(/view=changelog/, SLOW);
  await expect(btn).toBeFocused();
});

test('?view=changelog opens the dialog on load, in dark mode too', async ({ page }) => {
  await route(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/?view=changelog');
  await expect(page.getByRole('dialog', { name: "What's new" }).getByText('An older change.')).toBeVisible(SLOW);
  await page.screenshot({ path: 'test-results/changelog-dark.png' });
});

test('a missing change log shows a message instead of breaking', async ({ page }) => {
  await route(page, 404);
  await page.goto('/');
  await page.getByRole('button', { name: /What.s new/ }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'change log could not be loaded' })).toBeVisible(SLOW);
});
