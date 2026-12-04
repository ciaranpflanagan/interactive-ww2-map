import { test, expect, type Page } from './helpers/base';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map; __selectEvent: (id: string) => void };
const ready = (page: Page) => page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
const params = (page: Page) => new URL(page.url()).searchParams;
const view = (page: Page) => page.evaluate(() => { const m = (window as unknown as W).__map; return { z: m.getZoom(), lat: m.getCenter().lat, lon: m.getCenter().lng }; });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const mockIgn = (page: Page) => page.route('**/data.geopf.fr/wmts**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));

test('a deep link restores event, date, view and basemap, and keeps the stored preference', async ({ page }) => {
  await mockIgn(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('ww2map-basemap', 'aerial-1980'));
  await page.goto('/?event=omaha-beach&date=1944-06-10&z=12&lat=49.37&lon=-0.87&basemap=satellite');
  await ready(page);
  await expect(page.getByTestId('event-panel').getByRole('heading', { name: 'Omaha Beach' })).toBeVisible();
  await expect(page.getByTestId('current-date')).toHaveText('10 June 1944');
  await expect(page.getByTestId('map')).toHaveAttribute('data-basemap', 'satellite');
  await page.waitForTimeout(1500); // the event's fly-to must not override the linked view
  const v = await view(page);
  expect(v.z).toBeCloseTo(12, 0);
  expect(v.lat).toBeCloseTo(49.37, 1);
  expect(v.lon).toBeCloseTo(-0.87, 1);
  expect(await page.evaluate(() => localStorage.getItem('ww2map-basemap'))).toBe('aerial-1980');
  expect(errors).toEqual([]);
});

test('the URL follows selection, date and view; Back returns to the previous event', async ({ page }) => {
  await page.goto('/?event=omaha-beach&date=1944-06-06');
  await ready(page);
  await page.getByRole('slider', { name: 'Date' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => params(page).get('date')).toBe('1944-06-07');

  const historyLen = await page.evaluate(() => history.length);
  await page.evaluate(() => (window as unknown as W).__selectEvent('utah-beach'));
  await expect.poll(() => params(page).get('event')).toBe('utah-beach');
  await expect.poll(() => page.evaluate(() => history.length)).toBe(historyLen + 1);
  await expect(page.getByTestId('event-panel').getByRole('heading', { name: 'Utah Beach' })).toBeVisible();

  await page.evaluate(() => (window as unknown as W).__map.jumpTo({ center: [-1.2, 49.1], zoom: 9 }));
  await expect.poll(() => params(page).get('z')).toBe('9');
  expect(params(page).get('lat')).toBe('49.1');
  expect(params(page).get('lon')).toBe('-1.2');
  await expect.poll(() => page.evaluate(() => history.length)).toBe(historyLen + 1); // panning replaces, never pushes

  await page.goBack();
  await expect(page.getByTestId('event-panel').getByRole('heading', { name: 'Omaha Beach' })).toBeVisible();
  expect(params(page).get('event')).toBe('omaha-beach');
});

test('invalid parameters fall back to defaults without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?event=no-such-event&date=1944-13-45&z=abc&lat=999&lon=x&basemap=bogus');
  await ready(page);
  await expect(page.getByTestId('current-date')).toHaveText('6 June 1944');
  await expect(page.getByTestId('map')).toHaveAttribute('data-basemap', 'map');
  await expect(page.getByTestId('event-panel')).toHaveCount(0);
  await expect.poll(() => params(page).has('event')).toBe(false);
  expect(params(page).get('date')).toBe('1944-06-06');
  expect(params(page).get('basemap')).toBe('map');
  expect(await page.evaluate(() => (window as unknown as W).__map.getZoom())).toBeCloseTo(7, 0);
  expect(errors).toEqual([]);
  // A well-formed date outside the data's range is ignored too.
  await page.goto('/?date=2030-01-01');
  await expect(page.getByTestId('current-date')).toHaveText('6 June 1944');
});

test('Copy link copies the current URL and says so', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.goto('/?event=omaha-beach&date=1944-06-08&basemap=satellite');
  await ready(page);
  await mockIgn(page);
  // The link carries the view only once the map has reported it, i.e. after the event's fly-to ends (slower on CI).
  await expect.poll(() => params(page).get('z')).not.toBeNull();
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Link copied' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  if (copied !== null) {
    const u = new URL(copied);
    expect(u.searchParams.get('event')).toBe('omaha-beach');
    expect(u.searchParams.get('date')).toBe('1944-06-08');
    expect(u.searchParams.get('basemap')).toBe('satellite');
    expect(u.searchParams.get('z')).not.toBeNull();
  }
});

test('Copy link falls back when the clipboard API is unavailable', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } }));
  await page.goto('/?event=omaha-beach');
  await ready(page);
  await page.evaluate(() => { document.execCommand = () => true; });
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByTestId('copy-status')).toHaveText(/Link copied/);
});
