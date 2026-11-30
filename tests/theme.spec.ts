import { test, expect, type Page } from '@playwright/test';

const ready = (page: Page) => page.waitForFunction(() => (window as unknown as { __mapReady?: boolean }).__mapReady === true, null, { timeout: 20_000 });
const dataTheme = (page: Page) => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
const bg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('Dark choice sets data-theme, restyles the map, keeps selection and survives reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await ready(page);
  const map = page.getByTestId('map');
  await expect(map).toHaveAttribute('data-map-theme', 'light');
  expect(await dataTheme(page)).toBeNull();
  await expect(page.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true');

  await page.evaluate(() => (window as unknown as { __selectEvent: (id: string) => void }).__selectEvent('omaha-beach'));
  await expect(page.getByTestId('event-panel')).toBeVisible();
  const lightBg = await bg(page);

  await page.getByRole('button', { name: 'Dark' }).click();
  await expect(page.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
  expect(await dataTheme(page)).toBe('dark');
  expect(await bg(page)).not.toBe(lightBg);
  await expect(map).toHaveAttribute('data-map-theme', 'dark');
  await ready(page);
  await expect(page.getByTestId('event-panel')).toBeVisible(); // selection kept
  const hasLayers = await page.evaluate(() => (window as unknown as { __mapReady: boolean }).__mapReady);
  expect(hasLayers).toBe(true);

  await page.reload();
  await ready(page);
  expect(await dataTheme(page)).toBe('dark');
  await expect(map).toHaveAttribute('data-map-theme', 'dark');
  await page.screenshot({ path: 'test-results/theme-dark.png' });

  await page.getByRole('button', { name: 'Light' }).click();
  await expect(map).toHaveAttribute('data-map-theme', 'light');
  expect(await dataTheme(page)).toBe('light');
  await page.screenshot({ path: 'test-results/theme-light.png' });
  expect(errors).toEqual([]);
});

test('System follows the emulated OS colour scheme live', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await ready(page);
  expect(await dataTheme(page)).toBeNull();
  await expect(page.getByTestId('map')).toHaveAttribute('data-map-theme', 'dark');
  const darkBg = await bg(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.getByTestId('map')).toHaveAttribute('data-map-theme', 'light');
  expect(await bg(page)).not.toBe(darkBg);
  await ready(page);
});

test('theme control is keyboard operable', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Light' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true');
  expect(await dataTheme(page)).toBe('light');
});
