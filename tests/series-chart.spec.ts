import { test, expect, type Page } from './helpers/base';
import AxeBuilder from '@axe-core/playwright';

type W = { __mapReady?: boolean };
const ready = (page: Page) => page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });
const cite = (quote: string) => [{ source: 'roskill-war-at-sea-ii', locator: 'fixture', quote }];

// Fixture series (invented numbers, tests only, never committed as data): two units, a gap, a range and a disputed month.
const FIXTURE = [{
  id: 'fx-losses', theatre: 'atlantic', title: 'Fixture losses', review: { status: 'unreviewed' },
  series: [
    { id: 'fx-tons', label: 'Fixture tonnage', unit: 'tons', points: [
      { month: '1940-07', value: 1000, cite: cite('1,000') }, { month: '1940-09', value: 3000, low: 2500, high: 3500, disputed: true, cite: cite('2,500-3,500') }, { month: '1943-03', value: 2000, cite: cite('2,000') }] },
    { id: 'fx-boats', label: 'Fixture boats', unit: 'U-boats', points: [{ month: '1943-05', value: 41, cite: cite('41') }] },
  ],
}];

async function open(page: Page, url: string, fixture = true) {
  if (fixture) await page.route('**/data/series-atlantic.json', (r) => r.fulfill({ json: FIXTURE }));
  await page.goto(url);
  await ready(page);
}

test.describe('losses chart', () => {
  test('shows only for the Atlantic theatre and marks the timeline date', async ({ page }) => {
    await open(page, '/?theatre=western-europe&date=1944-06-06');
    await expect(page.getByTestId('series-chart')).toHaveCount(0);
    await page.getByRole('combobox', { name: /theatre/i }).selectOption('atlantic');
    await expect(page.getByTestId('series-chart')).toBeVisible();
    const left = async () => parseFloat((await page.getByTestId('series-now').evaluate((e) => (e as HTMLElement).style.left)));
    const a = await left();
    await page.getByRole('slider', { name: 'Date' }).press('End');
    await expect.poll(left).toBeGreaterThan(a);
  });

  test('keyboard focus on a month shows values and source; a hidden table has the same numbers', async ({ page }) => {
    await open(page, '/?theatre=atlantic&date=1943-03-10');
    const first = page.getByRole('button', { name: /July 1940/ });
    await first.focus();
    await expect(page.getByTestId('series-readout')).toContainText('Fixture tonnage: 1,000 tons');
    await page.keyboard.press('ArrowRight');
    const readout = page.getByTestId('series-readout');
    await expect(readout).toContainText('September 1940');
    await expect(readout).toContainText('range 2,500–3,500');
    await expect(readout).toContainText('disputed');
    await expect(readout).toContainText('Roskill');
    await expect(page.locator('table.sr-only tbody tr')).toHaveCount(4); // 1940-07, 1940-09, 1943-03, 1943-05
    await expect(page.locator('table.sr-only')).toContainText('no cited figure');
    await page.screenshot({ path: test.info().outputPath('chart.png') });
  });

  test('clicking a month moves the timeline there', async ({ page }) => {
    await open(page, '/?theatre=atlantic&date=1944-06-06');
    await page.getByRole('button', { name: /March 1943/ }).click();
    await expect(page.getByTestId('current-date')).toHaveText('15 March 1943');
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`no axe violations, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, '/?theatre=atlantic&date=1943-03-10');
      await expect(page.getByTestId('series-chart')).toBeVisible();
      const r = await new AxeBuilder({ page }).include('[data-testid=series-chart]').analyze();
      expect(r.violations).toEqual([]);
    });
  }

  test('real data: Roskill months are cited', async ({ page }) => {
    await open(page, '/?theatre=atlantic&date=1943-03-10', false);
    await page.getByRole('button', { name: /March 1943/ }).focus();
    await expect(page.getByTestId('series-readout')).toContainText('627,377');
    await expect(page.getByTestId('series-readout')).toContainText('The War at Sea');
  });
});
