import { test, expect } from './helpers/base';

// The one test that talks to the real GEBCO WMS. It skips, rather than flakes, when the service is slow or blocked.
test.use({ realBasemap: true });

test('the real GEBCO WMS answers a tile request with an image', async ({ page }) => {
  test.setTimeout(60_000);
  const url = 'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=GEBCO_LATEST&STYLES=&FORMAT=image/png&TRANSPARENT=false&SRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX=-5009377,5621521,-2504688,8123000';
  const res = await page.request.get(url, { timeout: 15_000 }).catch(() => null);
  test.skip(!res, 'GEBCO is not reachable or too slow from here');
  expect(res!.ok()).toBe(true);
  expect(res!.headers()['content-type']).toContain('image/png');
});
