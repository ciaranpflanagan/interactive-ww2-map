import { test, expect, type Page } from './helpers/base';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map };
const ready = (page: Page) => page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
const picker = (page: Page) => page.getByRole('combobox', { name: 'Basemap' });
const attrib = (page: Page) => page.locator('.maplibregl-ctrl-attrib');

// 1x1 PNG stands in for GEBCO tiles so these tests never touch the network.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
async function mockGebco(page: Page) {
  const requested: string[] = [];
  await page.route('**/wms.gebco.net/**', (route) => { requested.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'image/png', body: PNG }); });
  return requested;
}

test('the Ocean option loads GEBCO tiles and shows the GEBCO attribution', async ({ page }) => {
  const requested = await mockGebco(page);
  await page.goto('/');
  await ready(page);
  await picker(page).selectOption('ocean');
  await expect(page.getByTestId('map')).toHaveAttribute('data-basemap', 'ocean');
  await expect.poll(() => requested.some((u) => u.includes('LAYERS=GEBCO_LATEST&') && /BBOX=-?[\d.]+,/.test(u)), { timeout: 15_000 }).toBe(true);
  await expect(attrib(page)).toContainText('Imagery reproduced from the GEBCO_2026 Grid, GEBCO Compilation Group (2026)');
  await expect(attrib(page).locator('a[href*="doi.org/10.5285/4f68d5c7"]')).toHaveCount(1);
  await expect(attrib(page)).toContainText('OpenStreetMap');
  expect(await page.evaluate(() => !!(window as unknown as W).__map.getLayer('events-point'))).toBe(true);
});

test('the Atlantic theatre opens on Ocean unless the reader chose a basemap; other theatres keep the map', async ({ page }) => {
  await mockGebco(page);
  await page.goto('/?theatre=atlantic');
  await ready(page);
  await expect(picker(page)).toHaveValue('ocean');
  await expect(page.getByTestId('map')).toHaveAttribute('data-basemap', 'ocean');

  // Switching theatre follows the default while nothing has been chosen.
  await page.getByLabel('Theatre').selectOption('western-europe');
  await expect(picker(page)).toHaveValue('map');
});

test('a basemap the reader picked is kept when they move to the Atlantic', async ({ page }) => {
  await mockGebco(page);
  await page.addInitScript(() => localStorage.setItem('ww2map-basemap', 'map'));
  await page.goto('/?theatre=atlantic');
  await ready(page);
  await expect(picker(page)).toHaveValue('map');
});
