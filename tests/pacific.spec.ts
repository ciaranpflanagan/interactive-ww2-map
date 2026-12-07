import { test, expect, type Page, mapSettled } from './helpers/base';
import { routeEvents } from './helpers/data-route';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map };
// Made-up fixtures (test only, not data): a route from 170°E to 170°W and an area spanning 180°.
const POINTS = [
  { at: '1942-06-01', coordinates: [170, 20] },
  { at: '1942-06-03', coordinates: [-170, 24] },
].map((p) => ({ ...p, cite: [{ source: 'wikidata' }] }));
const RING = [[175, 10], [-175, 10], [-175, 30], [175, 30], [175, 10]];

async function load(page: Page, extra: string) {
  await routeEvents(page, async (route) => {
    const res = await route.fetch();
    const events = await res.json();
    const tpl = events.find((e: { id: string }) => e.id === 'omaha-beach');
    const base = { ...tpl, parent: undefined, children: undefined, images: undefined, theatre: 'pacific', zoom: { min: 2 }, time: { ...tpl.time, start: '1942-06-01', end: '1942-06-10', precision: 'day' } };
    const track = { ...base, id: 'fx-pac-track', name: 'fx-pac-track', geometry: { ...tpl.geometry, type: 'LineString', coordinates: POINTS.map((p) => p.coordinates) }, track: { accuracy: 'approximate', points: POINTS } };
    const area = { ...base, id: 'fx-pac-area', name: 'fx-pac-area', areas: [{ accuracy: 'approximate', shape: { type: 'Polygon', coordinates: [RING], cite: [{ source: 'wikidata' }] }, valid: { from: '1942-06-01', to: '1942-06-10', cite: [{ source: 'wikidata' }] } }] };
    await route.fulfill({ response: res, json: [...events, track, area] });
  });
  await page.goto(`/?theatre=pacific&date=1942-06-04${extra}`);
  await page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
  await mapSettled(page);
}

test('the Pacific opens on the ocean basemap, framing Burma to Hawaii', async ({ page }, info) => {
  await load(page, '');
  await expect(page.getByTestId('map')).toHaveAttribute('data-basemap', 'ocean');
  const v = await page.evaluate(() => { const m = (window as unknown as W).__map, b = m.getBounds(); return { w: b.getWest(), e: b.getEast() }; });
  test.skip(info.project.name === 'mobile', 'a phone is too narrow to hold the whole theatre; the centre and zoom are the same');
  expect(v.w).toBeLessThan(100); // Burma ~95°E
  expect(v.e + (v.e < v.w ? 360 : 0)).toBeGreaterThan(200); // Hawaii ~155°W = 205°E
});

test('a track and an area across 180° are drawn short, not round the world', async ({ page }, info) => {
  await load(page, '');
  await page.evaluate(() => (window as unknown as W).__map.jumpTo({ center: [-172, 22], zoom: 4 }));
  await mapSettled(page);
  const shape = await page.evaluate(() => {
    const m = (window as unknown as W).__map;
    const span = (src: string, id: string) => {
      const f = m.querySourceFeatures(src).find((x) => x.properties?.id === id)!;
      const xs = JSON.stringify((f.geometry as unknown as { coordinates: unknown }).coordinates).match(/-?\d+(\.\d+)?(?=,-?\d+(\.\d+)?\])/g)!.map(Number);
      return Math.max(...xs) - Math.min(...xs);
    };
    return { track: span('events', 'fx-pac-track'), area: span('events-timed-areas', 'fx-pac-area'), markerRendered: m.queryRenderedFeatures(undefined, { layers: ['events-track-marker'] }).length };
  });
  expect(shape.track).toBeLessThan(25); // 20° of longitude, not 340°
  expect(shape.area).toBeLessThan(15);
  expect(shape.markerRendered).toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath('pacific-antimeridian.png') });
});
