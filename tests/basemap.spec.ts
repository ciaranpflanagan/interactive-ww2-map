import { test, expect, type Page } from './helpers/base';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map; __selectEvent: (id: string) => void };
const ready = (page: Page) => page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
const attrib = (page: Page) => page.locator('.maplibregl-ctrl-attrib');
const picker = (page: Page) => page.getByRole('combobox', { name: 'Basemap' });

// 1x1 transparent PNG: stands in for IGN tiles so these tests never depend on the network.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
async function mockIgn(page: Page) {
  const requested: string[] = [];
  await page.route('**/data.geopf.fr/wmts**', (route) => { requested.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'image/png', body: PNG }); });
  return requested;
}

const CASES = [
  { value: 'satellite', layer: 'ORTHOIMAGERY.ORTHOPHOTOS', style: 'normal', set: 'PM_0_19', attr: /BD ORTHO®/, hint: null, dates: 'dates_des_prises_de_vues_aeriennes-RVB' },
  { value: 'aerial-1950', layer: 'ORTHOIMAGERY.ORTHOPHOTOS.1950-1965', style: 'BDORTHOHISTORIQUE', set: 'PM_0_18', attr: /Aerial imagery 1950–65 © IGN – BD ORTHO® Historique/, hint: /nearest to 1944: 1950s/i, dates: null },
  { value: 'aerial-1965', layer: 'ORTHOIMAGERY.ORTHOPHOTOS.1965-1980', style: 'BDORTHOHISTORIQUE', set: 'PM_3_18', attr: /Aerial imagery 1965–80 © IGN – BD ORTHO® Historique/, hint: null, dates: 'dates_des_prises_de_vues_aeriennes-1965-1980' },
  { value: 'aerial-1980', layer: 'ORTHOIMAGERY.ORTHOPHOTOS.1980-1995', style: 'BDORTHOHISTORIQUE', set: 'PM_3_18', attr: /Aerial imagery 1980–95 © IGN – BD ORTHO® Historique/, hint: null, dates: null },
];

test('each option loads its own tiles, attribution and note; the plain map has none', async ({ page }) => {
  const requested = await mockIgn(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await ready(page);
  const map = page.getByTestId('map');
  await expect(picker(page)).toHaveValue('map');
  await expect(map).toHaveAttribute('data-basemap', 'map');
  expect(await page.evaluate(() => !!(window as unknown as W).__map.getLayer('imagery'))).toBe(false);

  for (const c of CASES) {
    requested.length = 0;
    await picker(page).selectOption(c.value);
    await expect(map).toHaveAttribute('data-basemap', c.value);
    const state = await page.evaluate(() => { const m = (window as unknown as W).__map; return { source: !!m.getSource('imagery'), layer: !!m.getLayer('imagery'), events: !!m.getLayer('events-point') }; });
    expect(state).toEqual({ source: true, layer: true, events: true });
    // The tile requests name this option's layer, style and matrix set.
    await expect.poll(() => requested.some((u) => u.includes(`LAYER=${c.layer}&`) && u.includes(`STYLE=${c.style}&`) && u.includes(`TILEMATRIXSET=${c.set}&`)), { timeout: 15_000 }).toBe(true);
    const tiles = await page.evaluate(() => ((window as unknown as W).__map.getSource('imagery') as unknown as { tiles: string[] }).tiles);
    expect(tiles).toHaveLength(1); // the previous option's source was replaced, not kept alongside
    expect(tiles[0]).toContain(`LAYER=${c.layer}&`);
    await expect(attrib(page)).toContainText(c.attr);
    await expect(attrib(page).locator('a[href*="open-licence"]')).toHaveCount(1);
    await expect(attrib(page)).toContainText('OpenStreetMap');
    if (c.dates) await expect(attrib(page).locator(`a[href*="${c.dates}"]`)).toHaveCount(1);
    const note = page.getByTestId('basemap-note');
    if (c.value === 'satellite') await expect(note).toHaveCount(0); else await expect(note).toContainText('different years');
    if (c.hint) await expect(note).toContainText(c.hint);
    await expect(picker(page).locator('option:checked')).toContainText(c.value === 'aerial-1950' ? 'nearest to 1944: 1950s' : /./);
  }

  await picker(page).selectOption('map');
  await expect(attrib(page)).not.toContainText('IGN');
  expect(await page.evaluate(() => { const m = (window as unknown as W).__map; return !!m.getLayer('imagery') || !!m.getSource('imagery'); })).toBe(false);
  expect(errors).toEqual([]);
});

test('keyboard use, persistence, theme switch, selection and clickable markers', async ({ page }) => {
  await mockIgn(page);
  await page.goto('/');
  await ready(page);
  const map = page.getByTestId('map');
  await page.evaluate(() => (window as unknown as W).__selectEvent('omaha-beach'));
  await expect(page.getByTestId('event-panel')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__map.isMoving()), { timeout: 10_000 }).toBe(false); // selection easeTo finished
  const view = await page.evaluate(() => { const m = (window as unknown as W).__map; return { z: m.getZoom(), c: m.getCenter().lng }; });

  // Keyboard: focus the select and step to the next option with the arrow key.
  await picker(page).focus();
  await expect(picker(page)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(picker(page)).toHaveValue('ocean');
  await expect(map).toHaveAttribute('data-basemap', 'ocean');
  await expect(page.getByTestId('event-panel')).toBeVisible(); // selection kept
  const after = await page.evaluate(() => { const m = (window as unknown as W).__map; return { z: m.getZoom(), c: m.getCenter().lng }; });
  expect(after.z).toBeCloseTo(view.z, 1);
  expect(after.c).toBeCloseTo(view.c, 3);

  await picker(page).selectOption('aerial-1950');
  // Theme switch while on a historical layer stays on it, and the layer is re-added after the style swap.
  await page.getByRole('group', { name: 'Colour theme' }).getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(map).toHaveAttribute('data-map-theme', 'dark');
  await ready(page);
  await expect(picker(page)).toHaveValue('aerial-1950');
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__map.getLayer('imagery')?.source)).toBe('imagery');
  await expect(attrib(page)).toContainText('1950–65');
  await expect(page.getByTestId('event-panel')).toBeVisible();

  // Markers stay clickable over imagery: close the panel, wait for a rendered point well inside the canvas, click it.
  await page.getByRole('button', { name: /close/i }).first().click();
  await expect(page.getByTestId('event-panel')).toBeHidden();
  const pointAt = () => page.evaluate(() => {
    const m = (window as unknown as W).__map;
    const r = m.getCanvas().getBoundingClientRect();
    const pts = m.queryRenderedFeatures({ layers: ['events-point'] }).map((f) => {
      const p = m.project((f.geometry as GeoJSON.Point).coordinates as [number, number]);
      const x = r.left + p.x, y = r.top + p.y;
      // Skip points under an overlay (the imagery note, panels): only a point the canvas itself receives the click for is clickable.
      return { x, y, ok: p.x > 40 && p.x < r.width - 90 && p.y > 70 && p.y < r.height - 40 && document.elementFromPoint(x, y) === m.getCanvas() };
    });
    return pts.find((p) => p.ok) ?? null;
  });
  await expect.poll(pointAt, { timeout: 15_000 }).not.toBeNull();
  const pt = (await pointAt())!;
  await page.mouse.click(pt.x, pt.y);
  await expect(page.getByTestId('event-panel')).toBeVisible();

  await page.reload();
  await ready(page);
  await expect(picker(page)).toHaveValue('aerial-1950');
  await expect(map).toHaveAttribute('data-basemap', 'aerial-1950');
});

test('an unknown stored value falls back to the map', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ww2map-basemap', 'bogus'));
  await page.goto('/');
  await ready(page);
  await expect(picker(page)).toHaveValue('map');
});

test('works when localStorage throws (private mode)', async ({ page }) => {
  await mockIgn(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => { throw new Error('denied'); };
    Storage.prototype.setItem = () => { throw new Error('denied'); };
  });
  await page.goto('/');
  await ready(page);
  await picker(page).selectOption('aerial-1980');
  await expect(page.getByTestId('map')).toHaveAttribute('data-basemap', 'aerial-1980');
  expect(errors).toEqual([]);
});
