import { test, expect } from './helpers/base';

// The one test that talks to the real OpenFreeMap. It skips, rather than flakes, when the network is slow or blocked.
test.use({ realBasemap: true });

test('the real OpenFreeMap style loads and the event layers are added', async ({ page }) => {
  test.setTimeout(60_000);
  const reachable = await page.request.get('https://tiles.openfreemap.org/styles/positron', { timeout: 8_000 }).then((r) => r.ok(), () => false);
  test.skip(!reachable, 'OpenFreeMap is not reachable or too slow from here');
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __mapReady?: boolean }).__mapReady === true, null, { timeout: 30_000 });
  const layers = await page.evaluate(() => (window as unknown as { __map: import('maplibre-gl').Map }).__map.getStyle().layers.length);
  expect(layers).toBeGreaterThan(20); // the real style has dozens of basemap layers; the blank one has one
});
