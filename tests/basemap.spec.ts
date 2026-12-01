import { test, expect, type Page } from '@playwright/test';

const ready = (page: Page) => page.waitForFunction(() => (window as unknown as { __mapReady?: boolean }).__mapReady === true, null, { timeout: 20_000 });
const select = (page: Page, id: string) => page.evaluate((i) => (window as unknown as { __selectEvent: (id: string) => void }).__selectEvent(i), id);

test('basemap toggle switches imagery, keeps selection, works with theme and survives reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await ready(page);
  const map = page.getByTestId('map');
  const mapBtn = page.getByRole('button', { name: 'Map', exact: true });
  const satBtn = page.getByRole('button', { name: 'Satellite' });
  await expect(mapBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(map).toHaveAttribute('data-basemap', 'map');

  await select(page, 'omaha-beach');
  await expect(page.getByTestId('event-panel')).toBeVisible();

  await satBtn.focus();
  await page.keyboard.press('Enter'); // keyboard operable
  await expect(satBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(map).toHaveAttribute('data-basemap', 'satellite');
  await expect(page.getByTestId('event-panel')).toBeVisible(); // selection kept
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('IGN');
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('OpenStreetMap');
  await expect(page.locator('.maplibregl-ctrl-attrib a[href*="open-licence"]')).toHaveCount(1);
  const state = () => page.evaluate(() => {
    const m = (window as unknown as { __map: import('maplibre-gl').Map }).__map;
    return { source: !!m.getSource('satellite'), layer: !!m.getLayer('satellite'), events: !!m.getLayer('events-point'), center: m.getCenter().lng };
  });
  const sat = await state();
  expect(sat.source && sat.layer && sat.events).toBe(true);
  // Markers stay clickable on imagery: close the panel, then click the point on the canvas.
  await page.getByRole('button', { name: /close/i }).first().click();
  await expect(page.getByTestId('event-panel')).toBeHidden();
  const pt = await page.evaluate(() => {
    const m = (window as unknown as { __map: import('maplibre-gl').Map }).__map;
    const f = m.queryRenderedFeatures({ layers: ['events-point'] })[0];
    if (!f) return null;
    const c = (f.geometry as GeoJSON.Point).coordinates as [number, number];
    const p = m.project(c); const r = m.getCanvas().getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  });
  expect(pt).not.toBeNull();
  await page.mouse.click(pt!.x, pt!.y);
  await expect(page.getByTestId('event-panel')).toBeVisible();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: 'test-results/basemap-satellite.png' });

  // Theme switch while in satellite stays in satellite.
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(map).toHaveAttribute('data-map-theme', 'dark');
  await ready(page);
  await expect(satBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('IGN');

  await page.reload();
  await ready(page);
  await expect(satBtn).toHaveAttribute('aria-pressed', 'true');

  await mapBtn.click();
  await expect(page.locator('.maplibregl-ctrl-attrib')).not.toContainText('IGN');
  expect((await state()).layer).toBe(false);
  expect(errors).toEqual([]);
});
