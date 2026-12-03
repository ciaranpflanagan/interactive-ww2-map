import { test, expect, type Page } from '@playwright/test';
import { serveEvents } from './helpers/data-route';
import { generateEvents } from './helpers/fixture-events';

// Several thousand generated events across the theatres (see helpers/fixture-events.ts), so what the app fetches is
// observable: the first load must hold the index and one theatre file, and the rest must arrive on demand.
const COUNT = 4000;
type W = { __mapReady?: boolean };
const ready = (page: Page) => page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
const picker = (page: Page) => page.getByRole('combobox', { name: 'Theatre' });
const params = (page: Page) => new URL(page.url()).searchParams;
const dataFiles = (requests: string[]) => requests.filter((f) => f !== 'sources.json');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let events: any[] = [];
async function open(page: Page, query = '', { delay = {} as Record<string, number> } = {}) {
  const requests: string[] = [];
  await serveEvents(page, async (origin) => {
    const idx = await (await page.request.get(`${origin}/data/index.json`)).json();
    const real = (await (await page.request.get(`${origin}/data/${idx.theatres[0].file}`)).json());
    events = generateEvents(COUNT, real.find((e: { id: string }) => e.id === 'omaha-beach') ?? real[0], { skeleton: true });
    return events;
  }, (file) => requests.push(file));
  if (Object.keys(delay).length) {
    await page.route(/\/data\/events-[a-z-]+\.json$/, async (route) => {
      const wait = delay[new URL(route.request().url()).pathname.split('/').pop()!.replace(/^events-|\.json$/g, '')];
      if (wait) await new Promise((r) => setTimeout(r, wait));
      await route.fallback();
    });
  }
  await page.goto(`/?date=1944-06-06${query}`);
  await ready(page);
  return requests;
}
const firstIn = (theatre: string | undefined) => events.find((e) => e.theatre === theatre)!;

test('the first load fetches only the index and the current theatre, not the other theatres', async ({ page }) => {
  const requests = await open(page);
  await expect(page.getByTestId('scope')).toContainText('Western Europe');
  expect(dataFiles(requests).sort()).toEqual(['events-western-europe.json', 'index.json']);
  expect(events.length).toBe(COUNT);
});

test('switching theatre shows a loading state, loads that file once, and filters to it', async ({ page }) => {
  const requests = await open(page, '', { delay: { pacific: 700 } });
  await picker(page).selectOption('pacific');
  await expect(page.getByTestId('data-loading')).toBeVisible();
  await expect(page.getByTestId('data-loading')).toContainText('Pacific');
  await page.screenshot({ path: test.info().outputPath('loading.png') });
  await expect(page.getByTestId('data-loading')).toBeHidden();
  expect(requests.filter((f) => f === 'events-pacific.json')).toHaveLength(1);
  expect(dataFiles(requests)).not.toContain('events-eastern-front.json');
  await expect(page.getByTestId('scope')).toContainText('Pacific');
  await picker(page).selectOption('western-europe'); // back: already loaded, no second fetch
  await picker(page).selectOption('pacific');
  expect(requests.filter((f) => f === 'events-pacific.json')).toHaveLength(1);
});

test('a deep link to an event in a theatre that is not loaded loads it and opens the event', async ({ page }) => {
  // No theatre in the link: the app starts on the default theatre, does not find the event there, and looks in the others.
  const target = firstIn('eastern-front');
  const requests = await open(page, `&event=${target.id}`);
  await expect(page.getByTestId('event-panel').getByRole('heading', { name: target.name })).toBeVisible();
  await expect(picker(page)).toHaveValue('eastern-front'); // the linked event names its theatre
  expect(dataFiles(requests)).toContain('events-eastern-front.json');
  expect(params(page).get('event')).toBe(target.id);
});

test('a deep link with theatre and event loads only that theatre', async ({ page }) => {
  const target = firstIn('pacific');
  const requests = await open(page, `&theatre=pacific&event=${target.id}`);
  await expect(page.getByTestId('event-panel').getByRole('heading', { name: target.name })).toBeVisible();
  expect(dataFiles(requests).sort()).toEqual(['events-pacific.json', 'index.json']);
});

test('a deep link to an event that exists nowhere is dropped once every theatre is loaded', async ({ page }) => {
  const requests = await open(page, '&event=no-such-event');
  await expect(page.getByTestId('event-panel')).toHaveCount(0);
  await expect.poll(() => params(page).has('event')).toBe(false);
  expect(dataFiles(requests)).toHaveLength(1 + new Set(events.map((e) => e.theatre ?? 'unassigned')).size);
});

test('an event with no theatre is found by deep link and appears under All theatres', async ({ page }) => {
  const target = firstIn(undefined);
  await open(page, `&event=${target.id}`);
  await expect(page.getByTestId('event-panel').getByRole('heading', { name: target.name })).toBeVisible();
  await picker(page).selectOption('all');
  await expect(page.getByTestId('filter-count')).toHaveText(`${COUNT} events`);
});

test('search covers every theatre: it loads them, and choosing a result opens its theatre', async ({ page }) => {
  const target = firstIn('mediterranean-north-africa');
  const requests = await open(page);
  expect(dataFiles(requests)).toHaveLength(2);
  const box = page.getByRole('combobox', { name: 'Search events by name' });
  await box.fill(target.name);
  const option = page.getByRole('option', { name: `${target.name} battle`, exact: true });
  await expect(option).toBeVisible();
  await option.click();
  await expect(page.getByTestId('event-panel').getByRole('heading', { name: target.name })).toBeVisible();
  await expect(picker(page)).toHaveValue('mediterranean-north-africa');
  await expect.poll(() => params(page).get('theatre')).toBe('mediterranean-north-africa');
  await page.screenshot({ path: test.info().outputPath('after-search.png') });
});

test('All theatres loads every file and counts every event', async ({ page }) => {
  await open(page);
  await picker(page).selectOption('all');
  await expect(page.getByTestId('filter-count')).toHaveText(`${COUNT} events`);
});
