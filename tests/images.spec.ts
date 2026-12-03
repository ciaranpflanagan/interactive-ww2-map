import { test, expect, type Page } from '@playwright/test';
import { routeEvents } from './helpers/data-route';

// 1x1 grey PNG, served in place of Commons so the test needs no network.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const cite = [{ source: 'wikidata', locator: 'Q1' }];
const mk = (name: string, extra = {}) => ({
  src: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${name}.jpg`,
  alt: `Alt for ${name}`, caption: `Caption for ${name}`, credit: 'Jane Photographer', license: 'CC BY-SA 4.0',
  filePage: `https://commons.wikimedia.org/wiki/File:${name}.jpg`, cite, ...extra,
});

async function open(page: Page, id: string, images: unknown[]) {
  await routeEvents(page, async (route) => {
    const res = await route.fetch();
    const events = await res.json();
    events.find((e: { id: string }) => e.id === id).images = images;
    await route.fulfill({ response: res, json: events });
  });
  await page.route('https://upload.wikimedia.org/**', (route) =>
    route.request().url().includes('Broken') ? route.abort() : route.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as unknown as { __selectEvent?: unknown }).__selectEvent === 'function');
  await page.waitForFunction(() => (window as unknown as { __mapReady?: boolean }).__mapReady === true, null, { timeout: 15_000 });
  await page.evaluate((i) => (window as unknown as { __selectEvent: (id: string) => void }).__selectEvent(i), id);
}

test('hero image, credit line, thumbnail width and gallery', async ({ page }, info) => {
  const requested: string[] = [];
  page.on('request', (r) => { if (r.url().includes('upload.wikimedia.org')) requested.push(r.url()); });
  await open(page, 'omaha-beach', [mk('Hero', { hero: true }), mk('Second'), mk('Third')]);
  const panel = page.getByTestId('event-panel');
  const hero = panel.getByTestId('hero-image');
  await expect(hero.locator('img')).toHaveAttribute('alt', 'Alt for Hero');
  await expect(hero.locator('img')).toHaveJSProperty('complete', true);
  expect(requested.some((u) => u.includes('/thumb/a/ab/Hero.jpg/960px-Hero.jpg'))).toBe(true);
  expect(requested.some((u) => u.endsWith('/commons/a/ab/Hero.jpg'))).toBe(false);
  await expect(hero.locator('figcaption')).toContainText('Caption for Hero');
  await expect(hero.locator('.img-credit')).toHaveText('Jane Photographer · CC BY-SA 4.0 · Source');
  await expect(hero.getByRole('link', { name: 'Source' })).toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:Hero.jpg');
  await expect(panel.getByTestId('gallery-image')).toHaveCount(2);
  await expect(hero.locator('.cites')).toContainText('[1]'); // caption cite is numbered, never [0]
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: info.outputPath(`hero-${scheme}-${info.project.name}.png`) });
  }
});

test('lightbox opens, traps focus, closes with Esc and returns focus', async ({ page }) => {
  await open(page, 'omaha-beach', [mk('Hero', { hero: true })]);
  const trigger = page.getByTestId('hero-image').getByRole('button', { name: /Enlarge image/ });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const box = page.getByRole('dialog', { name: 'Alt for Hero' });
  await expect(box).toBeVisible();
  await expect(box.locator('img')).toHaveAttribute('src', /1280px-Hero\.jpg/);
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    expect(await box.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('broken image hides the frame but keeps caption and credit link', async ({ page }) => {
  await open(page, 'omaha-beach', [mk('Broken', { hero: true })]);
  const hero = page.getByTestId('hero-image');
  await expect(hero.locator('.img-frame')).toHaveCount(0);
  await expect(hero.getByRole('link', { name: 'Source' })).toBeVisible();
  await expect(hero).toContainText('Caption for Broken');
});
