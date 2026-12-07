import { test, expect, type Page } from './helpers/base';
import { routeEvents } from './helpers/data-route';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { readFileSync, readdirSync } from 'node:fs';

const FX = 'fx-modern-facts';
const c = (n: number) => [{ source: 'wikidata', locator: `Q1 P${n}`, quote: `figure ${n}` }];

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const placeImage = (name: string, extra = {}) => ({
  src: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${name}.jpg`, alt: `Alt for ${name}`, caption: `Caption for ${name}`,
  credit: 'Jane Photographer', license: 'CC BY-SA 4.0', filePage: `https://commons.wikimedia.org/wiki/File:${name}.jpg`, cite: c(6), ...extra,
});

async function open(page: Page, withImage = false) {
  await page.route('https://upload.wikimedia.org/**', (route) => route.fulfill({ body: PNG, contentType: 'image/png' }));
  await routeEvents(page, async (route) => {
    const res = await route.fetch();
    const events = await res.json();
    const tpl = events.find((e: { id: string }) => e.id === 'omaha-beach');
    const fx = {
      ...tpl, id: FX, name: FX, parent: undefined, children: undefined, images: undefined, facts: undefined,
      participants: undefined, zoom: { min: 4 },
      time: { ...tpl.time, cite: c(1) }, summary: { ...tpl.summary, cite: c(2) }, geometry: { ...tpl.geometry, cite: c(3) },
      modern: [{
        name: 'Fixture Cemetery', kind: 'cemetery', coordinates: [-0.85, 49.36], cite: c(4),
        ...(withImage ? { images: [placeImage('Pens')] } : {}),
        facts: [
          { label: 'Burials', value: '9,000–10,000', low: 9000, high: 10000, disputed: true, cite: c(5) },
          { label: 'Missing', value: '1,500', low: 1500, high: 1500, cite: c(4) },
        ],
      }],
    };
    await route.fulfill({ response: res, json: [...events, fx] });
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __mapReady?: boolean }).__mapReady === true, null, { timeout: 15_000 });
  await page.evaluate((x) => (window as unknown as { __selectEvent?: (id: string) => void }).__selectEvent?.(x), FX);
  const panel = page.getByTestId('event-panel');
  await expect(panel).toBeVisible();
  return panel;
}

test('a modern place shows its facts, disputed flag and numbered citations', async ({ page }) => {
  const panel = await open(page);
  const today = panel.locator('ul.modern');
  await expect(today.locator('dt')).toHaveText(['Burials', 'Missing']);
  await expect(today.locator('dd').first()).toContainText('9,000–10,000');
  await expect(today.locator('dd').first().locator('.disputed')).toBeVisible();
  // Render order: time 1, summary 2, place cite 3, burials 4, geometry 5.
  const marks = await today.locator('sup.cites a').allTextContents();
  expect(marks.length).toBe(3);
  expect(marks.every((m) => !m.includes('[0]'))).toBe(true);
  // Missing reuses the place's own cite, so it shares its number.
  expect(marks[2]).toBe(marks[0]);
  await panel.getByRole('button', { name: /^Sources \(\d+\)$/ }).click();
  await expect(panel.locator('.citation-list li')).toHaveCount(5);
  await page.screenshot({ path: test.info().outputPath('modern-facts.png') });
});

test('schema rejects a modern fact with no cite', () => {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  const v = ajv.compile(JSON.parse(readFileSync('schema/event.schema.json', 'utf8')));
  const file = readdirSync('data/events').find((f) => f.endsWith('.json'))!;
  const rec = JSON.parse(readFileSync(`data/events/${file}`, 'utf8'));
  const place = { name: 'X', kind: 'cemetery', coordinates: [-0.85, 49.36], cite: c(1) };
  expect(v({ ...rec, modern: [{ ...place, facts: [{ label: 'Burials', value: '1', cite: c(2) }] }] })).toBe(true);
  expect(v({ ...rec, modern: [{ ...place, facts: [{ label: 'Burials', value: '1' }] }] })).toBe(false);
  expect(v({ ...rec, modern: [{ ...place, facts: [{ label: 'Burials', value: '1', cite: [] }] }] })).toBe(false);
});

test('a modern place shows its image with caption, credit, licence and a numbered cite', async ({ page }) => {
  const panel = await open(page, true);
  const fig = panel.locator('ul.modern').getByTestId('gallery-image');
  await expect(fig.locator('img')).toHaveAttribute('alt', 'Alt for Pens');
  await expect(fig.locator('img')).toHaveJSProperty('complete', true);
  await expect(fig.locator('figcaption')).toContainText('Caption for Pens');
  await expect(fig.locator('.img-credit')).toHaveText('Jane Photographer · CC BY-SA 4.0 · Source');
  expect(await fig.locator('sup.cites a').allTextContents()).not.toContain('[0]');
  await fig.getByRole('button', { name: /Enlarge image/ }).click();
  await expect(page.getByRole('dialog', { name: 'Alt for Pens' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.screenshot({ path: test.info().outputPath('modern-image.png') });
});

test('schema accepts modern images and applies the event image rules', () => {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  const v = ajv.compile(JSON.parse(readFileSync('schema/event.schema.json', 'utf8')));
  const file = readdirSync('data/events').find((f) => f.endsWith('.json'))!;
  const rec = JSON.parse(readFileSync(`data/events/${file}`, 'utf8'));
  const place = { name: 'X', kind: 'museum', coordinates: [-0.85, 49.36], cite: c(1) };
  const withImages = (images: unknown[]) => ({ ...rec, modern: [{ ...place, images }] });
  expect(v(withImages([placeImage('A')]))).toBe(true);
  expect(v(withImages([placeImage('A', { license: 'All rights reserved' })]))).toBe(false);
  expect(v(withImages([placeImage('A', { src: 'https://example.com/a.jpg' })]))).toBe(false);
  expect(v(withImages([placeImage('A', { cite: [] })]))).toBe(false);
  expect(v(withImages([{ ...placeImage('A'), caption: undefined }]))).toBe(false);
});
