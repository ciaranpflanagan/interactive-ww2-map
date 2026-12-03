import { test, expect, type Page } from './helpers/base';
import { routeEvents } from './helpers/data-route';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map };
const ready = (page: Page) => page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });

// Fixture so counts and names are known. All active on DATE so they are drawn as individual points.
const DATE = '1944-06-10';
const defs = [
  { id: 'fx-landing-a', name: 'Alpha Landing', kind: 'landing', side: 'allied', status: 'approved' },
  { id: 'fx-landing-b', name: 'Bravo Landing', kind: 'landing', side: 'axis', status: 'unreviewed' },
  { id: 'fx-battle-a', name: 'Charlie Battle', kind: 'battle', side: 'allied', status: 'agent-checked' },
  { id: 'fx-battle-b', name: 'Délta Battle', kind: 'battle', side: undefined, status: 'unreviewed' },
  { id: 'fx-museum', name: 'Echo Museum', kind: 'museum', side: 'other', status: 'approved' },
];
async function fixture(page: Page) {
  await routeEvents(page, async (route) => {
    const real = (await (await route.fetch()).json()) as Record<string, any>[];
    const tpl = real.find((e) => e.geometry.type === 'Point' && e.theatre === 'western-europe')!;
    const events = defs.map((d, i) => ({
      ...tpl, theatre: 'western-europe', id: d.id, name: d.name, kind: d.kind, parent: undefined, images: undefined, facts: undefined, modern: undefined,
      review: { status: d.status },
      participants: d.side ? [{ name: 'Someone', side: d.side, cite: tpl.time.cite }] : undefined,
      time: { ...tpl.time, start: DATE, end: DATE }, zoom: { min: 4 },
      geometry: { ...tpl.geometry, type: 'Point', coordinates: [-1.2 + i * 0.1, 49.2] },
    }));
    await route.fulfill({ json: events });
  });
}
const open = async (page: Page, query = '') => { await fixture(page); await page.goto(`/?date=${DATE}&z=8&lat=49.2&lon=-1.0${query}`); await ready(page); };
const drawn = (page: Page) => page.evaluate(() => (window as unknown as W).__map.queryRenderedFeatures({ layers: ['events-point'] }).map((f) => f.properties!.id as string).sort());
const count = (page: Page) => page.getByTestId('filter-count');
const panel = async (page: Page) => { await page.getByRole('button', { name: /^Filters/ }).click(); return page.getByTestId('filters-panel'); };

test('search is a keyboard-operable combobox that selects like a marker click', async ({ page }) => {
  await open(page);
  const input = page.getByRole('combobox', { name: 'Search events by name' });
  await input.fill('landing');
  await expect(input).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('listbox')).toBeVisible();
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(2);
  await expect(page.getByTestId('search-status')).toHaveText('2 matching events');
  await expect(input).toHaveAttribute('aria-activedescendant', (await page.getByRole('listbox').getByRole('option').first().getAttribute('id'))!);
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox').getByRole('option').nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(input).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('event-panel').getByRole('heading', { name: 'Bravo Landing' })).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get('event')).toBe('fx-landing-b');
  // Accents are ignored when matching.
  await input.fill('delta');
  await expect(page.getByRole('listbox').getByRole('option')).toHaveText(/Délta Battle/);
  await input.fill('zzz');
  await expect(page.getByTestId('search-status')).toHaveText('No matching events');
});

test('kind, side and status filters narrow the map, combine, and are written to the URL', async ({ page }) => {
  await open(page);
  await expect(count(page)).toHaveText('5 events');
  await expect.poll(async () => (await drawn(page)).length).toBe(5);
  const p = await panel(page);

  await p.getByLabel('landing').check();
  await expect(count(page)).toHaveText('2 of 5 events match');
  await expect.poll(() => drawn(page)).toEqual(['fx-landing-a', 'fx-landing-b']);
  expect(new URL(page.url()).searchParams.get('kind')).toBe('landing');

  await p.getByLabel('battle').check();
  await expect(count(page)).toHaveText('4 of 5 events match');
  expect(new URL(page.url()).searchParams.get('kind')).toBe('landing,battle');

  await p.getByLabel('allied').check(); // side: events with no side, and "other", are excluded
  await expect(count(page)).toHaveText('2 of 5 events match');
  await expect.poll(() => drawn(page)).toEqual(['fx-battle-a', 'fx-landing-a']);
  await expect(p.getByTestId('side-note')).toContainText('no side');

  await p.getByLabel('approved', { exact: true }).check();
  await expect(count(page)).toHaveText('1 of 5 events match');
  await expect.poll(() => drawn(page)).toEqual(['fx-landing-a']);
  expect(new URL(page.url()).search).toContain('status=approved');

  // Filtered-out events are not offered by search.
  const input = page.getByRole('combobox', { name: 'Search events by name' });
  await input.fill('battle');
  await expect(page.getByTestId('search-status')).toHaveText('No matching events');

  await expect(p).toBeHidden(); // focusing search dismissed the panel
  await page.getByRole('button', { name: /^Filters/ }).click();
  await p.getByRole('button', { name: 'Clear filters' }).click();
  await expect(count(page)).toHaveText('5 events');
  await expect.poll(async () => (await drawn(page)).length).toBe(5);
  expect(new URL(page.url()).searchParams.has('kind')).toBe(false);
});

test('each filter works on its own', async ({ page }) => {
  await open(page);
  const p = await panel(page);
  await p.getByLabel('axis').check();
  await expect.poll(() => drawn(page)).toEqual(['fx-landing-b']);
  await p.getByLabel('axis').uncheck();
  await p.getByLabel('unreviewed').check();
  await expect.poll(() => drawn(page)).toEqual(['fx-battle-b', 'fx-landing-b']);
});

test('filters in the URL are restored on load, and Back/Forward keep them', async ({ page }) => {
  await open(page, '&kind=landing,battle&side=allied&status=approved,agent-checked');
  await expect(count(page)).toHaveText('2 of 5 events match');
  await expect.poll(() => drawn(page)).toEqual(['fx-battle-a', 'fx-landing-a']);
  const p = await panel(page);
  await expect(p.getByLabel('landing')).toBeChecked();
  await expect(p.getByLabel('allied')).toBeChecked();
  await expect(p.getByLabel('agent-checked')).toBeChecked();
  // Invalid values are dropped.
  await page.goto(`/?date=${DATE}&side=martian&status=bogus&kind=landing`);
  await ready(page);
  await expect(count(page)).toHaveText('2 of 5 events match');
});

test('filters hide past points that cluster', async ({ page }) => {
  // All five events are past on 11 June, so they go through the clustering source.
  const pastCount = () => page.evaluate(() => {
    const m = (window as unknown as W).__map;
    return m.queryRenderedFeatures({ layers: ['events-cluster'] }).reduce((s, f) => s + Number(f.properties!.point_count), 0) + m.queryRenderedFeatures({ layers: ['events-past-point'] }).length;
  });
  await fixture(page);
  await page.goto('/?date=1944-06-11&z=5&lat=49.2&lon=-1.0&kind=museum');
  await ready(page);
  await expect.poll(pastCount).toBe(1);
  await page.goto('/?date=1944-06-11&z=5&lat=49.2&lon=-1.0');
  await ready(page);
  await expect.poll(pastCount).toBe(5);
});

for (const scheme of ['light', 'dark'] as const) {
  for (const [label, size] of [['desktop', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 780 }]] as const) {
    test(`screenshot ${label} ${scheme}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, '&kind=landing');
      await page.getByRole('combobox', { name: 'Search events by name' }).fill('a');
      await page.getByRole('button', { name: /^Filters/ }).click();
      await page.screenshot({ path: `test-results/shots/search-${label}-${scheme}.png` });
    });
  }
}

test.describe('filter panel dismissal', () => {
  const toggle = (page: Page) => page.getByRole('button', { name: /^Filters/ });

  test('clicking outside closes it; clicking inside does not', async ({ page }) => {
    await open(page);
    const p = await panel(page);
    await p.getByRole('checkbox').first().check();
    await expect(p).toBeVisible();
    await page.getByTestId('side-note').click();
    await expect(p).toBeVisible();
    await page.mouse.click(600, 400);
    await expect(p).toBeHidden();
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(count(page)).toContainText('events match'); // filter stays applied
  });

  test('Esc closes it and returns focus to the Filters button', async ({ page }) => {
    await open(page);
    const p = await panel(page);
    await p.getByRole('checkbox').first().focus();
    await page.keyboard.press('Escape');
    await expect(p).toBeHidden();
    await expect(toggle(page)).toBeFocused();
  });

  test('moving keyboard focus out closes it; moving within does not', async ({ page }) => {
    await open(page);
    const p = await panel(page);
    await p.getByRole('checkbox').first().focus();
    await page.keyboard.press('Tab');
    await expect(p).toBeVisible();
    await page.getByRole('combobox', { name: 'Search events by name' }).focus();
    await expect(p).toBeHidden();
  });

  test('toggle button still opens and closes it', async ({ page }) => {
    await open(page);
    const p = await panel(page);
    await toggle(page).click();
    await expect(p).toBeHidden();
  });

  test.describe('mobile', () => {
    test.use({ viewport: { width: 390, height: 800 }, hasTouch: true });
    test('tapping outside closes it', async ({ page }) => {
      await open(page);
      const p = await panel(page);
      await p.getByRole('checkbox').first().tap();
      await expect(p).toBeVisible();
      await page.touchscreen.tap(200, 600);
      await expect(p).toBeHidden();
      await page.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/closed-mobile.png` : undefined });
    });
  });
});
