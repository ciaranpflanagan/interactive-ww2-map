import { test, expect, type Page, mapSettled } from './helpers/base';
import { routeEvents } from './helpers/data-route';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map };
// A made-up route (test fixture only, not data): three vertices, one at hour precision.
const POINTS = [
  { at: '1941-05-24', coordinates: [-30, 60] },
  { at: '1941-05-25T12:00', coordinates: [-35, 56] },
  { at: '1941-05-27', coordinates: [-40, 52] },
].map((p) => ({ ...p, cite: [{ source: 'wikidata' }] }));

async function load(page: Page, date: string, extra = '') {
  await routeEvents(page, async (route) => {
    const res = await route.fetch();
    const events = await res.json();
    const tpl = events.find((e: { id: string }) => e.id === 'omaha-beach');
    const fx = {
      ...tpl, id: 'fx-track', name: 'fx-track', parent: undefined, children: undefined, images: undefined, zoom: { min: 3 },
      time: { ...tpl.time, start: '1941-05-24', end: '1941-05-28', precision: 'day' },
      geometry: { ...tpl.geometry, type: 'LineString', coordinates: POINTS.map((p) => p.coordinates) },
      track: { accuracy: 'approximate', points: POINTS },
    };
    await route.fulfill({ response: res, json: [...events, fx] });
  });
  await page.goto(`/?date=${date}${extra}`);
  await page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
  await page.evaluate(() => (window as unknown as W).__map.jumpTo({ center: [-35, 56], zoom: 4 }));
  await mapSettled(page);
}

const state = (page: Page) => page.evaluate(() => {
  const m = (window as unknown as W).__map;
  const feats = (src: string) => m.querySourceFeatures(src).filter((f) => f.properties?.id === 'fx-track');
  const drawn = feats('events')[0]?.geometry as unknown as { coordinates: number[][] } | undefined;
  const rest = feats('events-track-rest')[0]?.geometry as unknown as { coordinates: number[][] } | undefined;
  const marker = feats('events-track-marker')[0]?.geometry as unknown as { coordinates: number[] } | undefined;
  return { drawn: drawn?.coordinates.length ?? 0, rest: rest?.coordinates.length ?? 0, marker: marker?.coordinates ?? null, arrows: new Set(feats('events-arrows').map((f) => JSON.stringify(f.geometry))).size }; // querySourceFeatures repeats a feature per tile
});

test('a timed track is drawn up to the timeline day, with a marker at the interpolated position', async ({ page }) => {
  await load(page, '1941-05-23');
  // Before the first point: nothing drawn, no marker.
  await expect.poll(() => state(page)).toEqual({ drawn: 0, rest: 0, marker: null, arrows: 0 });
  await page.getByRole('slider', { name: 'Date' }).focus();

  // 24 May (end of day): 1 day into a 36 h leg... the first leg runs 24 May 00:00 to 25 May 12:00, so 24 h of 36 h.
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await state(page)).drawn).toBe(2);
  let s = await state(page);
  expect(s.rest).toBe(3); // current position + two remaining vertices
  expect(s.arrows).toBe(1);
  expect(s.marker![0]).toBeCloseTo(-30 - (5 * 24) / 36, 1);
  expect(s.marker![1]).toBeCloseTo(60 - (4 * 24) / 36, 1);

  // 25 May: past the 12:00 vertex, one third of the way along the second leg (12 h of 36 h).
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await state(page)).drawn).toBe(3);
  s = await state(page);
  expect(s.marker![0]).toBeCloseTo(-35 - 5 / 3, 1);
  expect(s.marker![1]).toBeCloseTo(56 - 4 / 3, 1);
  const marker = s.marker!;

  // The marker is where the map draws it.
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__map.queryRenderedFeatures(undefined, { layers: ['events-track-marker'] }).length)).toBeGreaterThan(0);

  // After the last point (27 May) the track is complete and the marker sits at its end; it stays while the event is in range (to 28 May).
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await state(page)).rest).toBe(0);
  s = await state(page);
  expect(s.drawn).toBe(3);
  expect(s.marker![0]).toBeCloseTo(-40, 1); // source tiles quantise coordinates a little
  expect(s.marker![1]).toBeCloseTo(52, 1);
  expect(s.marker).not.toEqual(marker);

  // Back before the start: gone again.
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft');
  await expect.poll(() => state(page)).toEqual({ drawn: 0, rest: 0, marker: null, arrows: 0 });
});

test('selecting a track fits the map to the whole route, and the screenshot shows it', async ({ page }, info) => {
  await load(page, '1941-05-25');
  await page.evaluate(() => (window as unknown as W).__map.jumpTo({ center: [10, 40], zoom: 7 }));
  await page.evaluate(() => (window as unknown as { __selectEvent: (i: string) => void }).__selectEvent('fx-track'));
  await expect(page.getByTestId('event-panel')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__map.isMoving()), { timeout: 5000 }).toBe(false);
  const inView = await page.evaluate((pts) => {
    const m = (window as unknown as W).__map, r = m.getCanvas().getBoundingClientRect();
    const panel = document.querySelector('[data-testid="event-panel"]')!.getBoundingClientRect();
    return pts.map((c) => {
      const p = m.project(c as [number, number]);
      const x = r.left + p.x, y = r.top + p.y;
      const covered = x >= panel.left && x <= panel.right && y >= panel.top && y <= panel.bottom;
      return p.x >= 0 && p.x <= r.width && p.y >= 0 && p.y <= r.height && !covered;
    });
  }, POINTS.map((p) => p.coordinates));
  expect(inView).toEqual([true, true, true]);
  await page.screenshot({ path: info.outputPath('track.png') });
});

test('with prefers-reduced-motion the fit to a track is instant', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const { blankBasemap } = await import('./helpers/base');
  await blankBasemap(page);
  await load(page, '1941-05-25');
  await page.evaluate(() => (window as unknown as W).__map.jumpTo({ center: [10, 40], zoom: 7 }));
  await page.evaluate(() => { (window as unknown as { __selectEvent: (i: string) => void }).__selectEvent('fx-track'); });
  await expect(page.getByTestId('event-panel')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as W).__map.isMoving())).toBe(false);
  expect(await page.evaluate(() => Math.round((window as unknown as W).__map.getCenter().lng))).toBeLessThan(-20);
  await ctx.close();
});
