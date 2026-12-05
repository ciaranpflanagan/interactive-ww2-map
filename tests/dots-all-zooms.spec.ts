import { test, expect, type Page } from './helpers/base';
import { routeEvents } from './helpers/data-route';
import { THEATRES } from '../src/theatres';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map };
const DATE = '1943-07-10';

// Fixture: two events per theatre at its default centre, both with a deep zoom.min, so only the "no minimum zoom" rule can show them.
async function fixture(page: Page) {
  await routeEvents(page, async (route) => {
    const real = (await (await route.fetch()).json()) as Record<string, any>[];
    const tpl = real.find((e) => e.geometry.type === 'Point')!;
    const events = THEATRES.flatMap((t) => [0, 1].map((i) => ({
      ...tpl, id: `fx-${t.id}-${i}`, name: `Fixture ${t.id} ${i}`, kind: 'battle', theatre: t.id, parent: undefined, images: undefined, facts: undefined, modern: undefined, track: undefined, areas: undefined,
      time: { ...tpl.time, start: DATE, end: DATE }, zoom: { min: 12 },
      geometry: { ...tpl.geometry, type: 'Point', coordinates: [t.center[0] + i * 0.01, t.center[1]] },
    })));
    await route.fulfill({ json: events });
  });
}

for (const t of THEATRES) {
  test(`${t.label}: dots or clusters show at the theatre's default view`, async ({ page }, info) => {
    await fixture(page);
    await page.goto(`/?date=${DATE}&z=2&lat=30&lon=30`);
    await page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
    await page.getByRole('combobox', { name: 'Theatre' }).selectOption(t.id);
    await expect.poll(() => page.evaluate(() => {
      const m = (window as unknown as W).__map;
      return !m.isMoving() ? m.queryRenderedFeatures({ layers: ['events-point', 'events-past-point', 'events-cluster'] }).length : -1;
    }), { timeout: 15_000 }).toBeGreaterThan(0);
    expect(await page.evaluate(() => (window as unknown as W).__map.getZoom())).toBeLessThan(12);
    if (t.id === 'western-europe' || t.id === 'pacific') await page.screenshot({ path: `test-results/dots-${t.id}-${info.project.name}.png` });
  });
}
