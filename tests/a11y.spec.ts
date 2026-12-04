import { test, expect, type Page } from './helpers/base';
import AxeBuilder from '@axe-core/playwright';
import { routeEvents } from './helpers/data-route';

const ready = (page: Page) => page.waitForFunction(() => (window as unknown as { __mapReady?: boolean }).__mapReady === true, null, { timeout: 20_000 });
const themeBtn = (page: Page, name: 'Light' | 'Dark') => page.getByRole('group', { name: 'Colour theme' }).getByRole('button', { name, exact: true });

// The map canvas and the basemap's own controls are third-party; everything we render is checked.
async function audit(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('.maplibregl-map').analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${label}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

for (const theme of ['Light', 'Dark'] as const) {
  test(`axe: main views, ${theme} theme`, async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await themeBtn(page, theme).click();
    await ready(page);
    await audit(page, 'main');

    await page.getByRole('button', { name: /^Filters/ }).click();
    await audit(page, 'filters');
    await page.getByRole('button', { name: /^Filters/ }).click();

    await page.getByRole('combobox', { name: 'Search events by name' }).fill('a');
    await audit(page, 'search');
    await page.getByRole('combobox', { name: 'Search events by name' }).fill('');

    await page.evaluate(() => (window as unknown as { __selectEvent: (id: string) => void }).__selectEvent('omaha-beach'));
    await expect(page.getByTestId('event-panel')).toBeVisible();
    await audit(page, 'panel');

    await page.getByRole('button', { name: 'Sources & method' }).click();
    await expect(page.getByRole('dialog', { name: 'Sources and method' })).toBeVisible();
    await audit(page, 'about');
    await page.screenshot({ path: `test-results/a11y-about-${theme}.png` });
  });
}

test('keyboard: search selects an event, panel closes back to search, dialogs trap and restore focus, focus rings show', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  const search = page.getByRole('combobox', { name: 'Search events by name' });
  await search.fill('omaha');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('event-panel')).toBeVisible();
  // Escape closes the About dialog and focus returns to its opener.
  const about = page.getByRole('button', { name: 'Sources & method' });
  await about.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Sources and method' })).toBeVisible();
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('dialog'))).toBe(true); // Tab stays inside the modal
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(about).toBeFocused();
  // Every control shows a focus indicator (ring, outline) when focused by keyboard.
  for (const c of [about, page.getByRole('slider', { name: 'Date' }), page.getByRole('button', { name: 'Play' }), page.getByRole('combobox', { name: 'Basemap' }), page.getByRole('button', { name: 'Legend' })]) {
    if (!(await c.isVisible())) continue; // e.g. the legend is hidden under the mobile bottom sheet
    await c.focus();
    const s = await c.evaluate((el) => { const x = getComputedStyle(el); return x.boxShadow !== 'none' || (x.outlineStyle !== 'none' && parseFloat(x.outlineWidth) > 0); });
    expect(s).toBe(true);
  }
  await page.getByTestId('event-panel').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByTestId('event-panel')).toHaveCount(0);
  await expect(search).toBeFocused();
});

test('reduced motion: selecting an event jumps the timeline and map without animating', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // A fixture event, so the test never depends on the real data (its size changes the load time, and so whether the event is already loaded).
  await routeEvents(page, async (route) => {
    const real = (await (await route.fetch()).json()) as Record<string, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
    const tpl = real.find((e) => e.geometry.type === 'Point' && e.theatre === 'western-europe')!;
    await route.fulfill({ json: [{ ...tpl, id: 'fx-reduced-motion', name: 'Fixture event', parent: undefined, images: undefined, facts: undefined, participants: undefined, modern: undefined, time: { ...tpl.time, start: '1944-06-06', end: '1944-06-06' }, zoom: { min: 4 } }] });
  });
  await page.goto('/?date=1944-06-01');
  await ready(page);
  await page.evaluate(() => (window as unknown as { __selectEvent: (id: string) => void }).__selectEvent('fx-reduced-motion'));
  // No wall-clock budget: the jump happens as soon as the event is selected and its data is in. Poll the DOM for the date,
  // then assert nothing is still animating (a tween would be mid-way, and a running animation is checked below).
  await expect(page.getByTestId('current-date')).toHaveText('6 June 1944');
  const animated = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
  expect(animated).toBe(0);
});
