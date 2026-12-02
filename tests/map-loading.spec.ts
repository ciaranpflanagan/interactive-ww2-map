import { test, expect } from '@playwright/test';

// The map chunk is held back so the loading state can be observed, then released.
for (const scheme of ['light', 'dark'] as const) {
  test(`shows an announced loading state while MapLibre loads, then the map (${scheme})`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: scheme });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await page.route(/\/assets\/MapView-[^/]*\.js$/, async (route) => { await gate; await route.continue(); });
    const eager: string[] = [];
    page.on('response', (r) => { if (/\/assets\/.*\.js$/.test(r.url())) eager.push(r.url()); });

    await page.goto('/');
    const loading = page.getByTestId('map-loading');
    await expect(loading).toBeVisible();
    await expect(loading).toHaveAttribute('role', 'status');
    await expect(loading).toHaveText('Loading map…');
    // The timeline and title render without the map.
    await expect(page.getByTestId('current-date')).toBeVisible();
    expect(eager.some((u) => /MapView-/.test(u))).toBe(false);
    const box = await loading.boundingBox();
    expect(box!.width).toBeGreaterThan(200);
    await page.screenshot({ path: `/tmp/claude-0/shots/loading-${scheme}-${info.project.name}.png` });

    release();
    await page.waitForFunction(() => (window as unknown as { __mapReady?: boolean }).__mapReady === true, null, { timeout: 20_000 });
    await expect(loading).toHaveCount(0);
    expect(await page.getByTestId('map').boundingBox()).toEqual(box);
    await page.screenshot({ path: `/tmp/claude-0/shots/loaded-${scheme}-${info.project.name}.png` });
  });
}
