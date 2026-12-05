import { test, expect, type Page, mapSettled } from './helpers/base';
import { routeEvents } from './helpers/data-route';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map };
const ring = (w: number, e: number) => [[[w, 50], [e, 50], [e, 56], [w, 56], [w, 50]]];
// Made-up phases (test fixture only, not data): the first runs 24-26 May, the second 27-28 May.
const AREAS = [
  { label: 'fx phase 1', accuracy: 'approximate', shape: { type: 'Polygon', coordinates: ring(-40, -30), cite: [{ source: 'wikidata' }] }, valid: { from: '1941-05-24', to: '1941-05-26', cite: [{ source: 'wikidata' }] } },
  { label: 'fx phase 2', accuracy: 'precise', shape: { type: 'Polygon', coordinates: ring(-34, -28), cite: [{ source: 'wikidata' }] }, valid: { from: '1941-05-27', to: '1941-05-28', cite: [{ source: 'wikidata' }] } },
];

async function load(page: Page, date: string) {
  await routeEvents(page, async (route) => {
    const res = await route.fetch();
    const events = await res.json();
    const tpl = events.find((e: { id: string }) => e.id === 'omaha-beach');
    const fx = { ...tpl, id: 'fx-areas', name: 'fx-areas', parent: undefined, children: undefined, images: undefined, zoom: { min: 3 }, time: { ...tpl.time, start: '1941-05-20', end: '1941-05-30', precision: 'day' }, areas: AREAS };
    await route.fulfill({ response: res, json: [...events, fx] });
  });
  await page.goto(`/?date=${date}`);
  await page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
  await page.evaluate(() => (window as unknown as W).__map.jumpTo({ center: [-34, 53], zoom: 4 }));
  await mapSettled(page);
}

/** Labels of the timed areas in the source, and their opacity once any fade has finished. */
const shown = (page: Page) => page.evaluate(() => {
  const m = (window as unknown as W).__map;
  const byKey = new Map(m.querySourceFeatures('events-timed-areas').map((f) => [String(f.properties?.key), f.properties]));
  return [...byKey.values()].filter((p) => p?.fade === 1).map((p) => p!.name as string).sort();
});

test('a timed area appears while the timeline is inside its dates and goes after', async ({ page }, info) => {
  await load(page, '1941-05-23');
  await expect.poll(() => shown(page)).toEqual([]);
  await page.getByRole('slider', { name: 'Date' }).focus();
  await page.keyboard.press('ArrowRight'); // 24 May: first day of phase 1
  await expect.poll(() => shown(page)).toEqual(['fx phase 1']);
  await page.screenshot({ path: info.outputPath('area-phase1.png') });
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); // 26 May: last day
  await expect.poll(() => shown(page)).toEqual(['fx phase 1']);
  await page.keyboard.press('ArrowRight'); // 27 May: phase 2 only
  await expect.poll(() => shown(page)).toEqual(['fx phase 2']);
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__map.queryRenderedFeatures(undefined, { layers: ['events-timed-area'] }).length)).toBeGreaterThan(0);
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); // 29 May: over
  await expect.poll(() => shown(page)).toEqual([]);
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); // back to 27 May
  await expect.poll(() => shown(page)).toEqual(['fx phase 2']);
});

test('areas are drawn beneath the event layers and the legend explains them', async ({ page }) => {
  await load(page, '1941-05-25');
  const order = await page.evaluate(() => (window as unknown as W).__map.getStyle().layers.map((l) => l.id));
  expect(order.indexOf('events-timed-area')).toBeLessThan(order.indexOf('events-area'));
  expect(order.indexOf('events-timed-area')).toBeLessThan(order.indexOf('events-point'));
  const toggle = page.getByTestId('legend').getByRole('button');
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click(); // collapsed by default on a phone
  await expect(page.getByTestId('legend')).toContainText('applies only for a time');
});

test('with prefers-reduced-motion an area switches without a fade', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const { blankBasemap } = await import('./helpers/base');
  await blankBasemap(page);
  await load(page, '1941-05-23');
  await page.getByRole('slider', { name: 'Date' }).focus();
  await page.keyboard.press('ArrowRight');
  // No intermediate opacity is ever set: the first state seen is the full one.
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__map.querySourceFeatures('events-timed-areas').map((f) => f.properties?.fade))).toContain(1);
  expect(await page.evaluate(() => (window as unknown as W).__map.querySourceFeatures('events-timed-areas').some((f) => (f.properties?.fade as number) < 1))).toBe(false);
  await ctx.close();
});
