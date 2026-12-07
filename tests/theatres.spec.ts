import { test, expect, type Page } from './helpers/base';
import { routeEvents } from './helpers/data-route';
import { scopeLabel, yearsLabel } from '../src/theatres';
import { windowFor, WAR_END, WAR_START } from '../src/time';
import { THEATRES as IMPORTER_THEATRES } from '../scripts/wikidata-lib';
import { THEATRES } from '../src/theatres';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map };
const ready = (page: Page) => page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
const params = (page: Page) => new URL(page.url()).searchParams;
const drawn = (page: Page) => page.evaluate(() => (window as unknown as W).__map.queryRenderedFeatures({ layers: ['events-point'] }).map((f) => f.properties!.id as string).sort());
const centre = (page: Page) => page.evaluate(() => { const c = (window as unknown as W).__map.getCenter(); return { lon: c.lng, lat: c.lat }; });

// Fixture: one event per theatre, all active on the same day, so the filter is the only thing that varies.
const DATE = '1943-07-10';
const defs = [
  { id: 'fx-west', name: 'West Event', theatre: 'western-europe', at: [-1.0, 49.2] },
  { id: 'fx-east', name: 'East Event', theatre: 'eastern-front', at: [37, 51] },
  { id: 'fx-med', name: 'Med Event', theatre: 'mediterranean-north-africa', at: [14, 37] },
  { id: 'fx-pac', name: 'Pacific Event', theatre: 'pacific', at: [160, -9] },
  { id: 'fx-none', name: 'Unplaced Event', theatre: undefined, at: [10, 45] },
];
async function fixture(page: Page) {
  await routeEvents(page, async (route) => {
    const real = (await (await route.fetch()).json()) as Record<string, any>[];
    const tpl = real.find((e) => e.geometry.type === 'Point')!;
    await route.fulfill({
      json: defs.map((d) => ({
        ...tpl, id: d.id, name: d.name, kind: 'battle', theatre: d.theatre, parent: undefined, images: undefined, facts: undefined, modern: undefined, track: undefined, areas: undefined,
        time: { ...tpl.time, start: DATE, end: DATE }, zoom: { min: 1 }, geometry: { ...tpl.geometry, type: 'Point', coordinates: d.at },
      })),
    });
  });
}
const open = async (page: Page, query = '') => { await fixture(page); await page.goto(`/?date=${DATE}&z=2&lat=30&lon=30${query}`); await ready(page); };
const picker = (page: Page) => page.getByRole('combobox', { name: 'Theatre' });

test.describe('logic', () => {
  test('the app and importer agree on theatre ids', () => {
    expect(THEATRES.map((t) => t.id)).toEqual([...IMPORTER_THEATRES]);
  });
  test('timeline windows: whole war, calendar year, calendar month, clipped to the war', () => {
    const d = Date.UTC(1944, 5, 6);
    expect(windowFor('war', d)).toEqual([WAR_START, WAR_END]);
    expect(windowFor('year', d)).toEqual([Date.UTC(1944, 0, 1), Date.UTC(1944, 11, 31)]);
    expect(windowFor('month', d)).toEqual([Date.UTC(1944, 5, 1), Date.UTC(1944, 5, 30)]);
    expect(windowFor('month', Date.UTC(2030, 0, 1))[0]).toBeLessThanOrEqual(windowFor('month', Date.UTC(2030, 0, 1))[1]); // out-of-war dates never invert the window
    expect(windowFor('year', Date.UTC(1939, 9, 1))[0]).toBe(WAR_START);
    expect(windowFor('month', Date.UTC(1945, 8, 2))[1]).toBe(WAR_END);
  });
  test('scope label comes from the theatre and the years its events cover', () => {
    const ev = (theatre: string | undefined, start: string) => ({ theatre, time: { start } }) as never;
    const events = [ev('western-europe', '1944-06-06'), ev('pacific', '1941-12-07'), ev('pacific', '1945-08-15')];
    expect(scopeLabel('western-europe', events)).toBe('Western Europe, 1944');
    expect(scopeLabel('pacific', events)).toBe('Pacific, 1941–45');
    expect(scopeLabel('all', events)).toBe('All theatres, 1941–45');
    expect(scopeLabel('eastern-front', events)).toBe('Eastern Front');
    expect(yearsLabel([])).toBe('');
  });
});

test('the picker offers the theatres, defaults to Western Europe and filters the map', async ({ page }) => {
  await open(page);
  await expect(picker(page)).toHaveValue('western-europe');
  const labels = await picker(page).locator('option').allTextContents();
  expect(labels).toEqual(expect.arrayContaining(['Western Europe', 'Eastern Front', 'Mediterranean and North Africa', 'Pacific']));
  await expect(page.getByTestId('scope')).toHaveText('Western Europe, 1943');
  await expect(page.getByTestId('filter-count')).toHaveText('1 events');
  await expect.poll(() => drawn(page)).toEqual(['fx-west']);

  await picker(page).selectOption('eastern-front');
  await expect(page.getByTestId('scope')).toHaveText('Eastern Front, 1943');
  await expect.poll(() => drawn(page)).toEqual(['fx-east']);
  await expect.poll(() => params(page).get('theatre')).toBe('eastern-front');
  await expect.poll(async () => (await centre(page)).lon, { timeout: 5000 }).toBeGreaterThan(30); // flew to the theatre's view

  await picker(page).selectOption('all');
  await expect(page.getByTestId('scope')).toHaveText('All theatres, 1943');
  await expect(page.getByTestId('filter-count')).toHaveText('5 events'); // includes the event with no theatre
  await expect.poll(() => drawn(page)).toContain('fx-none');
});

test('a deep link with theatre restores it, alongside event, date and z', async ({ page }) => {
  await open(page, '&theatre=pacific&event=fx-pac');
  await expect(picker(page)).toHaveValue('pacific');
  await expect(page.getByTestId('scope')).toHaveText('Pacific, 1943');
  await expect(page.getByTestId('event-panel').getByRole('heading', { name: 'Pacific Event' })).toBeVisible();
  await expect.poll(() => params(page).get('theatre')).toBe('pacific');
  const q = params(page);
  expect([q.get('theatre'), q.get('event'), q.get('date')]).toEqual(['pacific', 'fx-pac', DATE]);
});

test('an unknown theatre is ignored; switching theatre closes an event it does not hold', async ({ page }) => {
  await open(page, '&theatre=narnia');
  await expect(picker(page)).toHaveValue('western-europe');
  await open(page, '&event=fx-east');
  await expect(picker(page)).toHaveValue('eastern-front'); // the linked event names its theatre
  await expect(page.getByTestId('event-panel')).toBeVisible();
  await picker(page).selectOption('pacific');
  await expect(page.getByTestId('event-panel')).toHaveCount(0);
  await expect.poll(() => params(page).has('event')).toBe(false);
});

test.describe('timeline spans the whole war', () => {
  const slider = (p: Page) => p.getByRole('slider', { name: 'Date' });
  const levels = (p: Page) => p.getByRole('group', { name: 'Timeline zoom' });
  test('zooms between war, year and month; the date is kept', async ({ page }) => {
    await open(page);
    const win = page.getByTestId('timeline-window');
    await expect(win).toHaveText('July 1943');
    await expect(slider(page)).toHaveAttribute('max', '30'); // July: day-by-day
    await levels(page).getByRole('button', { name: 'Year' }).click();
    await expect(win).toHaveText('1943');
    await expect(slider(page)).toHaveAttribute('max', '364');
    await levels(page).getByRole('button', { name: 'Full war' }).click();
    await expect(win).toHaveText('1939–45');
    await expect(slider(page)).toHaveAttribute('max', String(Math.round((WAR_END - WAR_START) / 86_400_000)));
    await expect(page.getByTestId('current-date')).toHaveText('10 July 1943');
    await slider(page).focus();
    await page.keyboard.press('Home');
    await expect(page.getByTestId('current-date')).toHaveText('1 September 1939');
    await page.keyboard.press('End');
    await expect(page.getByTestId('current-date')).toHaveText('2 September 1945');
  });
  test('Full war works with deep links and the theatre picker, and there is no campaign selector', async ({ page }) => {
    await fixture(page);
    await page.goto('/?date=1941-12-07&theatre=pacific&z=3&lat=20&lon=160');
    await ready(page);
    await expect(page.getByRole('combobox', { name: 'Campaign' })).toHaveCount(0);
    await expect(levels(page).getByRole('button', { name: 'Campaigns' })).toHaveCount(0);
    await levels(page).getByRole('button', { name: 'Full war' }).click();
    await expect(page.getByTestId('timeline-window')).toHaveText('1939–45');
    await expect(page.getByTestId('current-date')).toHaveText('7 December 1941');
    await picker(page).selectOption('eastern-front');
    await expect(page.getByTestId('timeline-window')).toHaveText('1939–45');
    await expect(page.getByTestId('current-date')).toHaveText('10 July 1943'); // picking a theatre jumps to the middle of its events
    await expect.poll(() => page.url()).toContain('date=1943-07-10');
    await page.screenshot({ path: process.env.SHOT ?? 'test-results/full-war.png' });
  });
  test('picking a theatre switches to Full war and jumps to the middle of its events', async ({ page }) => {
    await routeEvents(page, async (route) => {
      const real = (await (await route.fetch()).json()) as Record<string, any>[];
      const tpl = real.find((e) => e.geometry.type === 'Point')!;
      const mk = (id: string, start: string) => ({ ...tpl, id, name: id, kind: 'battle', theatre: 'pacific', parent: undefined, images: undefined, facts: undefined, modern: undefined, track: undefined, areas: undefined, time: { ...tpl.time, start, end: start }, zoom: { min: 1 }, geometry: { ...tpl.geometry, type: 'Point', coordinates: [160, -9] } });
      await route.fulfill({ json: [mk('p1', '1941-12-07'), mk('p2', '1942-06-04'), mk('p3', '1945-08-15')] });
    });
    await page.goto('/?date=1944-06-06');
    await ready(page);
    await expect(page.getByTestId('timeline-window')).toHaveText('June 1944');
    await picker(page).selectOption('pacific');
    await expect(page.getByTestId('timeline-window')).toHaveText('1939–45');
    await expect(page.getByTestId('current-date')).toHaveText('4 June 1942');
    await expect(levels(page).getByRole('button', { name: 'Full war' })).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ path: process.env.SHOT ?? 'test-results/theatre-jump.png' });
  });
  test('stepping past the end of a month moves into the next one', async ({ page }) => {
    await fixture(page);
    await page.goto('/?date=1943-07-31');
    await ready(page);
    await slider(page).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('current-date')).toHaveText('1 August 1943');
    await expect(page.getByTestId('timeline-window')).toHaveText('August 1943');
  });
  test('dates outside 1 Sep 1939 – 2 Sep 1945 fall back to the default', async ({ page }) => {
    await fixture(page);
    await page.goto('/?date=1939-08-31');
    await expect(page.getByTestId('current-date')).toHaveText('6 June 1944');
  });
});
