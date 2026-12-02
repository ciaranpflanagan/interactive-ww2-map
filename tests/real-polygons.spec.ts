import { test, expect } from '@playwright/test';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map };

// Regression for #97: Charnwood and Spring stored a flat ring, which is invalid GeoJSON and did not render.
for (const [id, centre, date] of [['operation-charnwood', [-0.39, 49.195], '1944-07-10'], ['operation-spring', [-0.33, 49.10], '1944-07-26']] as const) {
  test(`${id} polygon from the real data renders`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`/?date=${date}`);
    await page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
    await page.evaluate((c) => (window as unknown as W).__map.jumpTo({ center: c as [number, number], zoom: 10.5 }), centre);
    await page.waitForFunction(() => (window as unknown as W).__map.loaded(), null, { timeout: 20_000 });
    await expect.poll(() => page.evaluate(() => {
      const m = (window as unknown as W).__map;
      return [...new Set(m.queryRenderedFeatures(undefined, { layers: ['events-area'] }).map((f) => String(f.properties?.id)))];
    })).toContain(id);
    await page.screenshot({ path: `test-results/${id}-${info.project.name}.png` });
    expect(errors).toEqual([]);
  });
}
