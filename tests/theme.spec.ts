import { test, expect, type Page } from '@playwright/test';
import { routeEvents } from './helpers/data-route';

const ready = (page: Page) => page.waitForFunction(() => (window as unknown as { __mapReady?: boolean }).__mapReady === true, null, { timeout: 20_000 });
const dataTheme = (page: Page) => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
// Scope to the theme control: other buttons (e.g. an image whose alt says "dark") must never match 'Dark', 'Light' or 'System'.
const themeBtn = (page: Page, name: 'System' | 'Light' | 'Dark') => page.getByRole('group', { name: 'Colour theme' }).getByRole('button', { name, exact: true });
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
  await expect(themeBtn(page, 'System')).toHaveAttribute('aria-pressed', 'true');

  await page.evaluate(() => (window as unknown as { __selectEvent: (id: string) => void }).__selectEvent('omaha-beach'));
  await expect(page.getByTestId('event-panel')).toBeVisible();
  const lightBg = await bg(page);

  await themeBtn(page, 'Dark').click();
  await expect(themeBtn(page, 'Dark')).toHaveAttribute('aria-pressed', 'true');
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

  await themeBtn(page, 'Light').click();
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
  await themeBtn(page, 'Light').focus();
  await page.keyboard.press('Enter');
  await expect(themeBtn(page, 'Light')).toHaveAttribute('aria-pressed', 'true');
  expect(await dataTheme(page)).toBe('light');
});

test('theme switch still works when an open event shows an image whose alt mentions dark, light and system', async ({ page }) => {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  await routeEvents(page, async (route) => {
    const res = await route.fetch();
    const events = await res.json();
    events.find((e: { id: string }) => e.id === 'omaha-beach').images = [{
      src: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Dark.jpg', hero: true,
      alt: 'A dark, cloudy sky over a light-coloured beach, with a system of trenches', caption: 'Caption', credit: 'Jane Photographer', license: 'CC BY-SA 4.0',
      filePage: 'https://commons.wikimedia.org/wiki/File:Dark.jpg', cite: [{ source: 'wikidata', locator: 'Q1' }],
    }];
    await route.fulfill({ response: res, json: events });
  });
  await page.route('https://upload.wikimedia.org/**', (route) => route.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await ready(page);
  await page.evaluate(() => (window as unknown as { __selectEvent: (id: string) => void }).__selectEvent('omaha-beach'));
  const hero = page.getByTestId('hero-image').getByRole('button', { name: /Enlarge image/ });
  await expect(hero).toBeVisible();
  // The unscoped, substring locators really do collide here; this is what the scoped ones guard against.
  expect(await page.getByRole('button', { name: 'Dark' }).count()).toBeGreaterThan(1);
  expect(await page.getByRole('button', { name: 'Light' }).count()).toBeGreaterThan(1);
  expect(await page.getByRole('button', { name: 'System' }).count()).toBeGreaterThan(1);

  await themeBtn(page, 'Dark').click();
  await expect(themeBtn(page, 'Dark')).toHaveAttribute('aria-pressed', 'true');
  expect(await dataTheme(page)).toBe('dark');
  await expect(page.getByTestId('map')).toHaveAttribute('data-map-theme', 'dark');
  await themeBtn(page, 'System').click();
  await expect(themeBtn(page, 'System')).toHaveAttribute('aria-pressed', 'true');
  expect(await dataTheme(page)).toBeNull();
  await themeBtn(page, 'Light').click();
  expect(await dataTheme(page)).toBe('light');
  await expect(hero).toBeVisible(); // selection and panel untouched
});
