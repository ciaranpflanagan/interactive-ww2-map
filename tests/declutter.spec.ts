import { test, expect, type Page } from './helpers/base';
import { routeEvents } from './helpers/data-route';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map; __selectEvent: (id: string) => void };
const ready = (page: Page) => page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
const idle = (page: Page) => page.evaluate(() => new Promise<void>((res) => {
  const m = (window as unknown as W).__map;
  // The clustering source fills separately from `events`, so wait for both, then for a frame that has drawn them.
  const done = () => (m.isMoving() || !m.isSourceLoaded('events') || !m.isSourceLoaded('events-clustered') ? requestAnimationFrame(done) : requestAnimationFrame(() => requestAnimationFrame(() => res())));
  done();
}));

// Fixture (selecting an event moves the timeline to its dates, so fx-past-5 gets its own): a stack of 12 past points close together, plus one active point nearby. Position- and count-dependent tests use this, not real events.
const DATE = '1944-06-10';
const CENTRE: [number, number] = [-1.0, 49.2];
async function fixture(page: Page) {
  await routeEvents(page, async (route) => {
    const real = (await (await route.fetch()).json()) as Record<string, any>[];
    const tpl = real.find((e) => e.geometry.type === 'Point' && e.theatre === 'western-europe')!;
    const make = (id: string, i: number, start: string, end: string) => ({
      ...tpl, theatre: 'western-europe', id, name: `Fixture ${id}`, parent: undefined, images: undefined, facts: undefined, participants: undefined, modern: undefined, track: undefined, areas: undefined,
      time: { ...tpl.time, start, end }, zoom: { min: 4 },
      geometry: { ...tpl.geometry, type: 'Point', coordinates: [CENTRE[0] + (i % 4) * 0.01, CENTRE[1] + Math.floor(i / 4) * 0.01] },
    });
    const past = Array.from({ length: 12 }, (_, i) => i === 5 ? make(`fx-past-${i}`, i, '1944-06-01', '1944-06-02') : make(`fx-past-${i}`, i, '1944-05-20', '1944-05-21'));
    await route.fulfill({ json: [...past, make('fx-active', 13, DATE, DATE)] });
  });
}
const open = async (page: Page, query = '') => { await fixture(page); await page.goto(`/?date=${DATE}&z=5&lat=${CENTRE[1]}&lon=${CENTRE[0]}${query}`); await ready(page); await loaded(page); await idle(page); };
// `__mapReady` and `isSourceLoaded` are already true for the empty sources, before the events fetch resolves and setData runs (the cause of the rendered-0 flake).
// So wait until the fixture itself is drawn: the active point, and the clustered past points.
const loaded = (page: Page) => expect.poll(async () => {
  const [active, past] = await Promise.all([rendered(page, 'events-point'), page.evaluate(() => (window as unknown as W).__map.querySourceFeatures('events-clustered').length)]);
  return active.some((p) => p!.id === 'fx-active') && past > 0;
}, { timeout: 20_000 }).toBe(true);
const rendered = (page: Page, layer: string) => page.evaluate((l) => (window as unknown as W).__map.queryRenderedFeatures({ layers: [l] }).map((f) => f.properties), layer);

test('overlapping past points cluster at low zoom, show their count, and a click zooms in', async ({ page }) => {
  await open(page);
  const clusters = await rendered(page, 'events-cluster');
  expect(clusters.length).toBeGreaterThan(0);
  expect(clusters.reduce((n, c) => n + Number(c!.point_count), 0)).toBe(12);
  await expect(page.getByTestId('map')).toBeVisible();
  const z0 = await page.evaluate(() => (window as unknown as W).__map.getZoom());
  const px = await page.evaluate(() => { const m = (window as unknown as W).__map; const f = m.queryRenderedFeatures({ layers: ['events-cluster'] })[0]; return m.project((f.geometry as GeoJSON.Point).coordinates as [number, number]); });
  const box = (await page.getByTestId('map').boundingBox())!;
  await page.mouse.click(box.x + px.x, box.y + px.y);
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__map.getZoom())).toBeGreaterThan(z0 + 1);
});

test('active and selected events are never clustered, even while the rest of the stack is', async ({ page }) => {
  await open(page);
  const count = async () => (await rendered(page, 'events-cluster')).reduce((n, c) => n + Number(c!.point_count), 0) + (await rendered(page, 'events-past-point')).length;
  expect((await rendered(page, 'events-point')).map((p) => p!.id)).toContain('fx-active'); // active: drawn individually
  expect(await count()).toBe(12);
  await page.evaluate(() => (window as unknown as W).__selectEvent('fx-past-5'));
  await expect(page.getByTestId('event-panel')).toBeVisible();
  await idle(page);
  expect((await rendered(page, 'events-point')).map((p) => p!.id)).toContain('fx-past-5'); // selected: drawn individually
  expect(await count()).toBe(11); // the rest of the stack is still clustered
});

test('the selected feature is not covered by the panel or sheet', async ({ page }, info) => {
  await open(page);
  await page.evaluate(() => (window as unknown as W).__selectEvent('fx-past-5'));
  await expect(page.getByTestId('event-panel')).toBeVisible();
  await idle(page);
  const r = await page.evaluate(() => {
    const m = (window as unknown as W).__map, c = m.getContainer().getBoundingClientRect();
    const f = m.queryRenderedFeatures({ layers: ['events-point'] }).find((x) => x.properties.id === 'fx-past-5')!;
    const p = m.project((f.geometry as GeoJSON.Point).coordinates as [number, number]);
    const panel = document.querySelector('[data-testid="event-panel"]')!.getBoundingClientRect();
    return { x: p.x + c.left, y: p.y + c.top, panel: { left: panel.left, right: panel.right, top: panel.top }, w: c.right, h: c.bottom };
  });
  expect(r.x).toBeGreaterThan(0); expect(r.x).toBeLessThan(r.w); expect(r.y).toBeGreaterThan(0);
  if (info.project.name === 'mobile') expect(r.y).toBeLessThan(r.panel.top - 8); // above the bottom sheet
  else expect(r.x).toBeGreaterThan(r.panel.right + 8); // right of the side panel
  await page.screenshot({ path: info.outputPath('selected.png') });
});

test('the pan is instant with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const before = await page.evaluate(() => (window as unknown as W).__map.getCenter().lng);
  await page.evaluate(() => { (window as unknown as W).__selectEvent('fx-past-5'); });
  await expect(page.getByTestId('event-panel')).toBeVisible();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const s = await page.evaluate(() => { const m = (window as unknown as W).__map; return { easing: m.isMoving(), lng: m.getCenter().lng }; });
  expect(s.easing).toBe(false);
  expect(s.lng).not.toBeCloseTo(before, 3);
});

test('a deep-linked view is kept exactly, with no selection offset', async ({ page }) => {
  await open(page, '&event=fx-past-5');
  await page.waitForTimeout(1200);
  const v = await page.evaluate(() => { const m = (window as unknown as W).__map; return { z: m.getZoom(), lat: m.getCenter().lat, lon: m.getCenter().lng }; });
  expect(v.z).toBeCloseTo(5, 1);
  expect(v.lat).toBeCloseTo(CENTRE[1], 3);
  expect(v.lon).toBeCloseTo(CENTRE[0], 3);
});
