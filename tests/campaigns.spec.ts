import { test, expect, type Page } from './helpers/base';
import { deriveCampaigns } from '../src/campaigns';
import type { WW2Event } from '../src/types';

type W = { __mapReady?: boolean; __map: import('maplibre-gl').Map };
const ready = (page: Page) => page.waitForFunction(() => (window as unknown as W).__mapReady === true, null, { timeout: 20_000 });

const ev = (id: string, o: Partial<WW2Event>, c: unknown = [0, 0]) =>
  ({ id, name: id, kind: 'operation', zoom: { min: 5 }, review: { status: 'unreviewed' }, time: { start: '1944-09-17', end: '1944-09-25', precision: 'day', cite: [] }, geometry: { type: 'Point', coordinates: c, accuracy: 'approximate', cite: [] }, summary: { text: '', cite: [] }, ...o }) as WW2Event;

test('campaigns are derived from top-level dated operations, extent includes descendants', () => {
  const list = deriveCampaigns([
    ev('a', {}, [5, 51]), ev('a-child', { kind: 'battle', parent: 'a' }, [6, 52]),
    ev('short', { time: { start: '1944-09-17', end: '1944-09-18', precision: 'day', cite: [] } }),
    ev('nodate', { time: { start: '1944-09-17', precision: 'day', cite: [] } }),
    ev('sub', { parent: 'a' }), ev('battle', { kind: 'battle' }),
  ]);
  expect(list.map((c) => c.id)).toEqual(['a']);
  expect(list[0].bounds).toEqual([0, 0, 6, 52]);
});

test('picking a campaign sets the timeline to its dates and recentres the map', async ({ page }) => {
  await page.goto('/?date=1943-07-10&z=3&lat=50&lon=30');
  await ready(page);
  await page.getByRole('group', { name: 'Timeline zoom' }).getByRole('button', { name: 'Campaigns' }).click();
  const select = page.getByRole('combobox', { name: 'Campaign' });
  await expect(select.locator('option', { hasText: 'Operation Market Garden' })).toHaveCount(1);
  await select.selectOption({ label: 'Operation Market Garden' });
  await expect(page.getByTestId('current-date')).toHaveText('17 September 1944');
  await expect(page.getByTestId('timeline-window')).toContainText('25 September 1944');
  await expect(page.getByRole('slider', { name: 'Date' })).toHaveAttribute('max', '8');
  await expect.poll(() => page.evaluate(() => { const c = (window as unknown as W).__map.getCenter(); return Math.round(c.lat); }), { timeout: 5000 }).toBeGreaterThanOrEqual(51);
  await page.screenshot({ path: process.env.SHOT ?? 'test-results/campaigns.png' });
});
