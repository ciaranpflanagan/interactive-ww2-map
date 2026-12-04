import { test, expect, type Page } from './helpers/base';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map; __thenMap?: import('maplibre-gl').Map };
const ready = (page: Page) => page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
async function mockIgn(page: Page) {
  const requested: string[] = [];
  await page.route('**/data.geopf.fr/wmts**', (route) => { requested.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'image/png', body: PNG }); });
  return requested;
}
const FRANCE = 'z=12&lat=49.37&lon=-0.87';
const divider = (page: Page) => page.getByTestId('swipe-divider');
const toggle = (page: Page) => page.getByRole('button', { name: 'Then and now' });

test('the control is offered in France, builds the comparison and shares it by URL', async ({ page }) => {
  const requested = await mockIgn(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?${FRANCE}`);
  await ready(page);
  await expect(toggle(page)).toBeEnabled();
  await expect(page.getByTestId('swipe-why')).toHaveCount(0);
  await toggle(page).click();
  await expect(page.getByTestId('map-then')).toBeVisible();
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '50');
  await expect(divider(page)).toHaveAccessibleName('Then and now divider');
  await page.waitForFunction(() => !!(window as unknown as W).__thenMap?.getLayer('imagery'));
  await expect.poll(() => requested.some((u) => u.includes('LAYER=ORTHOIMAGERY.ORTHOPHOTOS.1950-1965'))).toBe(true);
  expect(await page.evaluate(() => { const w = window as unknown as W; return !!w.__thenMap!.getLayer('events-point') && !!w.__map.getLayer('events-point'); })).toBe(true);
  await page.getByRole('combobox', { name: /Then layer/ }).selectOption('aerial-1980');
  await expect.poll(() => requested.some((u) => u.includes('LAYER=ORTHOIMAGERY.ORTHOPHOTOS.1980-1995'))).toBe(true);
  await page.getByRole('combobox', { name: /Now layer/ }).selectOption('satellite');
  await expect(page.getByTestId('map')).toHaveAttribute('data-basemap', 'satellite');
  await expect(page.getByTestId('swipe-attrib')).toContainText('Aerial imagery 1980–95 © IGN – BD ORTHO® Historique');
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('BD ORTHO®');
  await divider(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '52');
  await page.keyboard.press('Home');
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '0');
  await page.keyboard.press('End');
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '100');
  await page.keyboard.press('Home');
  for (let i = 0; i < 15; i++) await page.keyboard.press('ArrowRight');
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '30');
  await expect.poll(() => page.url()).toMatch(/split=30/);
  expect(page.url()).toContain('then=aerial-1980');
  expect(page.url()).toContain('basemap=satellite');
  const box = (await page.getByTestId('map').boundingBox())!;
  const d = (await divider(page).boundingBox())!;
  const y = d.y + d.height / 3;
  await page.mouse.move(d.x + d.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, y, { steps: 5 });
  await page.mouse.up();
  expect(Number(await divider(page).getAttribute('aria-valuenow'))).toBeGreaterThan(70);
  await page.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/swipe-${test.info().project.name}.png` : undefined });
  await toggle(page).click();
  await expect(page.getByTestId('map-then')).toHaveCount(0);
  await expect.poll(() => page.url()).not.toContain('then=');
  expect(errors).toEqual([]);
});

test('the then map ignores the pointer, so markers stay clickable on both sides of the divider', async ({ page, isMobile }) => {
  await mockIgn(page);
  await page.goto('/?then=aerial-1950');
  await ready(page);
  await page.waitForFunction(() => !!(window as unknown as W).__thenMap?.getLayer('events-point'));
  expect(await page.getByTestId('map-then').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  await page.evaluate(() => (window as unknown as { __selectEvent: (id: string) => void }).__selectEvent('omaha-beach'));
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__map.isMoving()), { timeout: 10_000 }).toBe(false);
  await page.getByRole('button', { name: /close/i }).first().click();
  await expect(page.getByTestId('event-panel')).toBeHidden();
  const pointAt = () => page.evaluate(() => {
    const m = (window as unknown as W).__map;
    const r = m.getCanvas().getBoundingClientRect();
    const pts = m.queryRenderedFeatures({ layers: ['events-point'] }).map((f) => {
      const p = m.project((f.geometry as GeoJSON.Point).coordinates as [number, number]);
      return { x: r.left + p.x, y: r.top + p.y, pct: (p.x / r.width) * 100, ok: p.x > 40 && p.x < r.width - 90 && p.y > 70 && p.y < r.height - 40 && document.elementFromPoint(r.left + p.x, r.top + p.y) === m.getCanvas() };
    });
    return pts.find((p) => p.ok) ?? null;
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__map.queryRenderedFeatures({ layers: ['events-point'] }).length), { timeout: 15_000 }).toBeGreaterThan(0);
  for (const side of ['then', 'now'] as const) {
    // Selecting an event flies the map, so find the marker again each time.
    await expect.poll(() => page.evaluate(() => (window as unknown as W).__map.isMoving()), { timeout: 10_000 }).toBe(false);
    await expect.poll(() => page.evaluate(() => (window as unknown as W).__map.queryRenderedFeatures({ layers: ['events-point'] }).length), { timeout: 15_000 }).toBeGreaterThan(0);
    // Centre a marker so it sits clear of the controls, which cover the top right of a phone-sized map.
    await page.evaluate(() => {
      const m = (window as unknown as W).__map;
      const f = m.queryRenderedFeatures({ layers: ['events-point'] })[0];
      m.jumpTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number] });
    });
    await divider(page).focus();
    await page.keyboard.press('Home'); // park the divider at the edge: at 50% it covers the centred marker
    await expect.poll(pointAt, { timeout: 15_000 }).not.toBeNull();
    const pt = (await pointAt())!;
    await divider(page).focus();
    if (side === 'then') { await page.keyboard.press('Home'); for (let i = 0; i < Math.ceil((pt.pct + 12) / 2); i++) await page.keyboard.press('ArrowRight'); } // marker left of the divider
    else { await page.keyboard.press('End'); for (let i = 0; i < Math.ceil((100 - pt.pct + 12) / 2); i++) await page.keyboard.press('ArrowLeft'); } // marker right of it
    const pos = Number(await divider(page).getAttribute('aria-valuenow'));
    expect(side === 'then' ? pos > pt.pct : pos < pt.pct).toBe(true);
    if (isMobile) await page.touchscreen.tap(pt.x, pt.y); else await page.mouse.click(pt.x, pt.y);
    await expect(page.getByTestId('event-panel')).toBeVisible();
    await page.getByRole('button', { name: /close/i }).first().click();
    await expect(page.getByTestId('event-panel')).toBeHidden();
  }
});

test('outside France the control is disabled and says why; a deep link restores the comparison', async ({ page }) => {
  await mockIgn(page);
  await page.goto('/?z=6&lat=52&lon=37');
  await ready(page);
  await expect(toggle(page)).toBeDisabled();
  await expect(page.getByTestId('swipe-why')).toContainText('France only for now');
  await page.goto(`/?${FRANCE}&then=aerial-1965&split=25&basemap=satellite`);
  await ready(page);
  await expect(divider(page)).toHaveAttribute('aria-valuenow', '25');
  await expect(page.getByRole('combobox', { name: /Then layer/ })).toHaveValue('aerial-1965');
  await expect(page.getByTestId('map')).toHaveAttribute('data-basemap', 'satellite');
});
