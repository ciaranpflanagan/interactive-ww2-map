import { test, expect, type Page } from '@playwright/test';
import { routeEvents } from './helpers/data-route';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map };
const sq = (x: number, y: number, d = 0.05) => [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]];
const SHAPES: Record<string, { type: string; coordinates: unknown; accuracy: string }> = {
  'fx-precise-area': { type: 'Polygon', coordinates: sq(-1.0, 49.30), accuracy: 'precise' },
  'fx-approx-area': { type: 'Polygon', coordinates: sq(-0.8, 49.30), accuracy: 'approximate' },
  'fx-multi-area': { type: 'MultiPolygon', coordinates: [sq(-0.6, 49.30), sq(-0.5, 49.35)], accuracy: 'approximate' },
  'fx-axis': { type: 'LineString', coordinates: [[-1.0, 49.15], [-0.85, 49.2], [-0.7, 49.2]], accuracy: 'approximate' },
};
const CENTRE: Record<string, [number, number]> = {
  'fx-precise-area': [-0.975, 49.325], 'fx-approx-area': [-0.775, 49.325], 'fx-multi-area': [-0.575, 49.325], 'fx-axis': [-0.85, 49.2],
};

async function load(page: Page) {
  await routeEvents(page, async (route) => {
    const res = await route.fetch();
    const events = await res.json();
    const tpl = events.find((e: { id: string }) => e.id === 'omaha-beach');
    const fx = Object.entries(SHAPES).map(([id, g]) => ({
      ...tpl, id, name: id, parent: undefined, children: undefined, images: undefined, zoom: { min: 4 },
      geometry: { ...tpl.geometry, ...g },
    }));
    await route.fulfill({ response: res, json: [...events, ...fx] });
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
  await page.evaluate(() => (window as unknown as W).__map.jumpTo({ center: [-0.75, 49.25], zoom: 9.5 }));
  await page.waitForFunction(() => (window as unknown as W).__map.loaded(), null, { timeout: 20_000 });
}

const rendered = (page: Page, layers: string[]) => page.evaluate((l) => {
  const m = (window as unknown as W).__map;
  return [...new Set(m.queryRenderedFeatures(undefined, { layers: l }).map((f) => String(f.properties?.id)))].sort();
}, layers);

test('areas fill, accuracy picks solid vs dashed, lines get an arrowhead', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await load(page);
  const dash = await page.evaluate(() => {
    const m = (window as unknown as W).__map;
    return { solid: m.getPaintProperty('events-line', 'line-dasharray') ?? null, approx: m.getPaintProperty('events-line-approx', 'line-dasharray'), arrow: m.getLayer('events-arrow')?.type };
  });
  expect(dash).toEqual({ solid: null, approx: [2, 2], arrow: 'symbol' });
  await expect.poll(() => rendered(page, ['events-area'])).toEqual(expect.arrayContaining(['fx-approx-area', 'fx-multi-area', 'fx-precise-area']));
  // Outlines: precise polygon solid; approximate polygon, MultiPolygon and the axis dashed.
  const solid = await rendered(page, ['events-line']);
  const dashed = await rendered(page, ['events-line-approx']);
  expect(solid).toContain('fx-precise-area');
  expect(solid).not.toContain('fx-approx-area');
  expect(dashed).toEqual(expect.arrayContaining(['fx-approx-area', 'fx-multi-area', 'fx-axis']));
  expect(dashed).not.toContain('fx-precise-area');
  expect(await rendered(page, ['events-arrow'])).toEqual(['fx-axis']);
  // Approximate fills are lighter.
  const opacity = await page.evaluate(() => JSON.stringify((window as unknown as W).__map.getPaintProperty('events-area', 'fill-opacity')));
  expect(opacity).toContain('approximate');
  expect(errors).toEqual([]);
});

test('clicking an area, a MultiPolygon part, a line or its arrowhead selects the event, and it is highlighted', async ({ page, isMobile }) => {
  await load(page);
  const panel = page.getByTestId('event-panel');
  const click = async (lngLat: [number, number]) => {
    await page.evaluate((c) => (window as unknown as W).__map.jumpTo({ center: c, zoom: 9.5 }), lngLat);
    await page.waitForFunction(() => (window as unknown as W).__map.loaded());
    await expect.poll(() => page.evaluate((c) => { const m = (window as unknown as W).__map; return m.queryRenderedFeatures(m.project(c)).map((f) => f.properties?.id).filter(Boolean)[0] ?? null; }, lngLat)).not.toBeNull();
    const p = await page.evaluate((c) => { const m = (window as unknown as W).__map; const pt = m.project(c); const r = m.getCanvas().getBoundingClientRect(); return { x: r.left + pt.x, y: r.top + pt.y }; }, lngLat);
    if (isMobile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
  };
  for (const id of ['fx-precise-area', 'fx-approx-area', 'fx-multi-area', 'fx-axis']) {
    await click(CENTRE[id]);
    await expect(panel.getByRole('heading', { name: id })).toBeVisible();
    await expect.poll(() => page.evaluate(() => [...new Set((window as unknown as W).__map.querySourceFeatures('events', { filter: ['==', ['get', 'selected'], true] }).map((f) => f.properties?.id))])).toEqual([id]);
    await page.getByRole('button', { name: 'Close' }).first().click();
  }
  // Second part of the MultiPolygon.
  await click([-0.475, 49.375]);
  await expect(panel.getByRole('heading', { name: 'fx-multi-area' })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).first().click();
  // Arrowhead at the end of the axis.
  await click([-0.7, 49.2]);
  await expect(panel.getByRole('heading', { name: 'fx-axis' })).toBeVisible();
});

test('panel states the accuracy and links to Sources & method', async ({ page }) => {
  await load(page);
  const panel = page.getByTestId('event-panel');
  for (const [id, text] of [['fx-precise-area', /precise: the solid/], ['fx-approx-area', /approximate: the dashed/]] as const) {
    await page.evaluate((i) => (window as unknown as { __selectEvent: (i: string) => void }).__selectEvent(i), id);
    await expect(panel).toContainText(text);
  }
  await panel.getByRole('button', { name: 'How locations are drawn' }).click();
  await expect(page.getByRole('dialog', { name: 'Sources and method' })).toBeVisible();
});

test('legend is collapsible by keyboard and explains solid vs dashed', async ({ page }) => {
  await load(page);
  const legend = page.getByTestId('legend');
  const toggle = legend.getByRole('button', { name: /Legend/ });
  if ((await toggle.getAttribute('aria-expanded')) === 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(legend).toContainText('approximate');
  await expect(legend).toContainText('Axis of advance');
  await page.keyboard.press('Space');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  // Clear of the scale control and attribution.
  await page.keyboard.press('Enter');
  const box = await legend.boundingBox();
  const scale = await page.locator('.maplibregl-ctrl-scale').boundingBox();
  if (box && scale) expect(box.y + box.height).toBeLessThanOrEqual(scale.y + 1);
});

test('shapes survive a theme switch and an imagery basemap; screenshots', async ({ page }, info) => {
  await page.route('**/data.geopf.fr/wmts**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') }));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await load(page);
  await page.getByRole('combobox', { name: 'Basemap' }).selectOption('satellite');
  await expect.poll(() => rendered(page, ['events-arrow'])).toEqual(['fx-axis']);
  await page.screenshot({ path: info.outputPath(`satellite-${info.project.name}.png`) });
  await page.getByRole('button', { name: /dark/i }).first().click();
  await page.waitForFunction(() => (window as unknown as W).__mapReady === true);
  await expect.poll(() => rendered(page, ['events-arrow'])).toEqual(['fx-axis']);
  await page.waitForFunction(() => (window as unknown as W).__map.loaded());
  await page.screenshot({ path: info.outputPath(`dark-satellite-${info.project.name}.png`) });
  expect(errors).toEqual([]);
});
