import { test, expect } from './helpers/base';
import { routeEvents } from './helpers/data-route';
import { THUMB_WIDTHS, snapWidth, thumbUrl } from '../src/components/Images';
import { commonsFileUrl } from '../src/wikipedia';
import { sourceUrl } from '../src/components/Citations';

const SRC = 'https://upload.wikimedia.org/wikipedia/commons/6/63/Canadian_Soldiers_Juno_Beach_Town.jpg';
const LOCATOR = "File:Canadian Soldiers Juno Beach Town.jpg, file description (revision 1274052543): date 'Taken on 6 June 1944'";

// Pure-function tests; no browser needed, so run them once.
test.describe('Commons helpers', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'pure logic, runs once'));

  test('thumbUrl only emits allowed widths', () => {
    for (let w = 1; w <= 4000; w += 7) {
      const width = Number(thumbUrl(SRC, w).match(/\/(\d+)px-/)?.[1]);
      expect(THUMB_WIDTHS, `requested ${w}`).toContain(width);
      expect(width >= Math.min(w, THUMB_WIDTHS[THUMB_WIDTHS.length - 1]), `requested ${w}`).toBe(true);
    }
    expect(snapWidth(640)).toBe(960);
    expect(snapWidth(320)).toBe(330);
    expect(snapWidth(330)).toBe(330);
    expect(thumbUrl(SRC, 640)).toBe('https://upload.wikimedia.org/wikipedia/commons/thumb/6/63/Canadian_Soldiers_Juno_Beach_Town.jpg/960px-Canadian_Soldiers_Juno_Beach_Town.jpg');
  });

  test('thumbUrl snaps widths on existing /thumb/ URLs too', () => {
    expect(thumbUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/6/63/F.jpg/200px-F.jpg', 640)).toContain('/960px-F.jpg');
  });

  test('commons locators link to the file page at the revision', () => {
    expect(commonsFileUrl(LOCATOR)).toBe('https://commons.wikimedia.org/wiki/File:Canadian_Soldiers_Juno_Beach_Town.jpg?oldid=1274052543');
    expect(commonsFileUrl('File:Foo bar.png')).toBe('https://commons.wikimedia.org/wiki/File:Foo_bar.png');
    expect(commonsFileUrl('File:Foo bar.png (oldid 99)')).toBe('https://commons.wikimedia.org/wiki/File:Foo_bar.png?oldid=99');
    expect(commonsFileUrl('Category:Juno Beach')).toBeUndefined();
    expect(commonsFileUrl('')).toBeUndefined();
  });

  test('sourceUrl uses it for wikimedia-commons and falls back to the register URL', () => {
    const s = { id: 'wikimedia-commons', title: 'Wikimedia Commons', url: 'https://commons.wikimedia.org/' } as never;
    expect(sourceUrl({ source: 'wikimedia-commons', locator: LOCATOR } as never, s)).toContain('/wiki/File:Canadian_Soldiers_Juno_Beach_Town.jpg?oldid=1274052543');
    expect(sourceUrl({ source: 'wikimedia-commons', locator: 'something else' } as never, s)).toBe('https://commons.wikimedia.org/');
  });
});

// The hero image is answered from a local 1x1 PNG, so CI never depends on upload.wikimedia.org (which rate-limits with HTTP 429 when agents share it).
// The same code path runs: a Commons URL goes through thumbUrl, and the test asserts the requested width is an allowed one.
// An opt-in live check against real Commons is below; it only runs with COMMONS_LIVE=1.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
async function heroTest(page: import('@playwright/test').Page, live: boolean) {
  await routeEvents(page, async (route) => {
    const res = await route.fetch();
    const events = await res.json();
    events.find((e: { id: string }) => e.id === 'omaha-beach').images = [{
      src: SRC, alt: 'Canadian infantry landing', caption: 'Canadian infantry on Juno Beach', credit: 'Ken Bell', license: 'Public domain',
      filePage: 'https://commons.wikimedia.org/wiki/File:Canadian_Soldiers_Juno_Beach_Town.jpg', hero: true,
      cite: [{ source: 'wikidata', locator: 'Q1' }],
    }];
    await route.fulfill({ response: res, json: events });
  });
  const requested: string[] = [];
  if (!live) await page.route('https://upload.wikimedia.org/**', (route) => { requested.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'image/png', body: PNG }); });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __mapReady?: boolean }).__mapReady === true, null, { timeout: 15_000 });
  await page.evaluate(() => (window as unknown as { __selectEvent: (id: string) => void }).__selectEvent('omaha-beach'));
  const img = page.getByTestId('hero-image').locator('img');
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth), { timeout: 20_000 }).toBeGreaterThan(0);
  return requested;
}

test('hero image loads from a Commons URL (local fixture)', async ({ page }) => {
  const requested = await heroTest(page, false);
  const widths = requested.map((u) => Number(u.match(/\/(\d+)px-/)?.[1])).filter(Boolean);
  expect(widths.length).toBeGreaterThan(0);
  for (const w of widths) expect(THUMB_WIDTHS).toContain(w);
});

// Opt-in: COMMONS_LIVE=1 npx playwright test tests/commons.spec.ts. Skips when Commons is unreachable or rate-limiting.
test('hero image loads from real Commons (live, opt-in)', async ({ page }) => {
  test.skip(!process.env.COMMONS_LIVE, 'live Commons check is opt-in: set COMMONS_LIVE=1');
  const statuses: number[] = [];
  page.on('requestfailed', (r) => { if (r.url().includes('upload.wikimedia.org')) statuses.push(0); });
  page.on('response', (r) => { if (r.url().includes('upload.wikimedia.org')) statuses.push(r.status()); });
  await heroTest(page, true).catch((e) => { test.skip(statuses.some((c) => c === 0 || c === 429 || c >= 500), `Commons returned ${statuses.join(',')}`); throw e; });
});
