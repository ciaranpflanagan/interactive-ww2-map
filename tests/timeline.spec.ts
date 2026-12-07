import { test, expect, blankBasemap, type Page } from './helpers/base';

type W = { __mapReady?: boolean; __selectEvent: (id: string) => void };
const ready = (page: Page) => page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
const select = (page: Page, id: string) => page.evaluate((i) => (window as unknown as W).__selectEvent(i), id);
const date = (page: Page) => page.getByTestId('current-date');
const slider = (page: Page) => page.getByRole('slider', { name: 'Date' });

test.describe('timeline follows the selected event', () => {
  test('moves to the start date of an event outside the current day (animated)', async ({ page }) => {
    await page.goto('/?date=1944-06-06');
    await ready(page);
    await select(page, 'operation-cobra');
    await expect(date(page)).not.toHaveText('25 July 1944'); // still travelling: not an instant jump
    await expect(date(page)).toHaveText('25 July 1944');
  });

  test('does not move when the event covers the current day', async ({ page }) => {
    await page.goto('/?date=1944-07-27');
    await ready(page);
    await select(page, 'operation-cobra');
    await expect(page.getByTestId('event-panel')).toBeVisible();
    await page.waitForTimeout(800);
    await expect(date(page)).toHaveText('27 July 1944');
  });

  test('is instant with prefers-reduced-motion', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    // A context made by hand skips the `page` fixture, so without this the test loads the live OpenFreeMap style: slow or rate-limited, and `ready` times out.
    await blankBasemap(page);
    await page.goto('/?date=1944-06-06');
    await ready(page);
    // Record every date the timeline shows, so "instant" means "no intermediate day was ever rendered" rather than "fast enough".
    await page.evaluate(() => {
      const el = document.querySelector('[data-testid="current-date"]')!;
      const seen: string[] = [el.textContent ?? ''];
      (window as unknown as { __dates: string[] }).__dates = seen;
      new MutationObserver(() => seen.push(el.textContent ?? '')).observe(el, { childList: true, characterData: true, subtree: true });
    });
    await select(page, 'operation-cobra');
    await expect(date(page)).toHaveText('25 July 1944');
    const seen = await page.evaluate(() => (window as unknown as { __dates: string[] }).__dates);
    expect([...new Set(seen)]).toEqual(['6 June 1944', '25 July 1944']);
    await ctx.close();
  });
});

test.describe('timeline keyboard control', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/?date=1944-06-15');
    await ready(page);
    await slider(page).focus();
  });

  test('arrows step one day', async ({ page }) => {
    await page.keyboard.press('ArrowRight');
    await expect(date(page)).toHaveText('16 June 1944');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(date(page)).toHaveText('14 June 1944');
  });

  test('Page Up / Page Down step one week', async ({ page }) => {
    await page.keyboard.press('PageUp');
    await expect(date(page)).toHaveText('22 June 1944');
    await page.keyboard.press('PageDown');
    await page.keyboard.press('PageDown');
    await expect(date(page)).toHaveText('8 June 1944');
  });

  test('Home / End jump to the ends of the range', async ({ page }) => {
    const max = Number(await slider(page).getAttribute('max'));
    await page.keyboard.press('Home');
    await expect(slider(page)).toHaveValue('0');
    const first = await date(page).textContent();
    await page.keyboard.press('End');
    await expect(slider(page)).toHaveValue(String(max));
    expect(await date(page).textContent()).not.toBe(first);
  });

  test('announces a readable date as the value text', async ({ page }) => {
    await page.keyboard.press('ArrowRight');
    await expect(slider(page)).toHaveAttribute('aria-valuetext', '16 June 1944');
  });

  test('has a visible focus indicator', async ({ page }) => {
    await expect(slider(page)).toBeFocused();
    const o = await slider(page).evaluate((el) => getComputedStyle(el).outlineStyle + ' ' + getComputedStyle(el).outlineWidth);
    expect(o).toBe('solid 2px');
  });
});
