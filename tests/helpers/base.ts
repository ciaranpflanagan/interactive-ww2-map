import { test as base, type Page } from '@playwright/test';

/**
 * Basemap fixture. OpenFreeMap's style, tiles and glyphs are answered locally with a blank style, so map tests are fast
 * and never wait on an external tile server (CI saw `map.loaded()` time out on a slow one, #131).
 * Opt out with `test.use({ realBasemap: true })`, as the one smoke test in basemap-real.spec.ts does.
 */
const BLANK_STYLE = (theme: 'light' | 'dark') => ({
  version: 8,
  name: `blank-${theme}`,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  // The real style credits OpenStreetMap through its vector source; the blank one keeps that credit so attribution tests still hold.
  sources: { base: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank">&copy; OpenStreetMap contributors</a>' } },
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': theme === 'dark' ? '#1b1b1b' : '#f2efe9' } }, { id: 'base-empty', type: 'line', source: 'base' }],
});

export async function blankBasemap(page: Page) {
  // Playwright tries the most recently registered route first, so the catch-all goes first.
  // An empty glyph range is a valid, empty protobuf: labels draw nothing, but no request leaves the machine.
  await page.route('https://tiles.openfreemap.org/**', (route) => route.fulfill({ status: 200, contentType: 'application/x-protobuf', body: '' }));
  await page.route('https://tiles.openfreemap.org/styles/*', (route) =>
    route.fulfill({ json: BLANK_STYLE(route.request().url().endsWith('/dark') ? 'dark' : 'light') }));
}

export const test = base.extend<{ realBasemap: boolean }>({
  realBasemap: [false, { option: true }],
  page: async ({ page, realBasemap }, use) => {
    if (!realBasemap) await blankBasemap(page);
    await use(page);
  },
});
export * from '@playwright/test';

/** Resolves once the event source is loaded and the map is not moving. Unlike `map.loaded()` it ignores basemap tiles. */
export const mapSettled = (page: Page, timeout = 20_000) => page.waitForFunction(() => {
  const m = (window as unknown as { __map: import('maplibre-gl').Map }).__map;
  return !m.isMoving() && m.isSourceLoaded('events');
}, null, { timeout });
