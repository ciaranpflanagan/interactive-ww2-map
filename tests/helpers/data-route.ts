import type { Page } from '@playwright/test';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ev = any;
const DATA_FILES = /\/data\/(index|events-[a-z-]+)\.json$/;
export const bucketOf = (e: Ev) => (typeof e.theatre === 'string' ? e.theatre : 'unassigned');

/**
 * Serves `index.json` and `events-<theatre>.json` for an event list, the way scripts/build-data.ts writes them.
 * `getEvents` runs once, on the first data request. `onRequest` sees each data file name as it is fetched.
 */
export async function serveEvents(page: Page, getEvents: (origin: string) => Promise<Ev[]>, onRequest?: (file: string) => void) {
  let built: Promise<{ index: unknown; buckets: Map<string, Ev[]> }> | undefined;
  const build = (origin: string) => (built ??= getEvents(origin).then((events) => {
    const buckets = new Map<string, Ev[]>();
    for (const e of events) buckets.set(bucketOf(e), [...(buckets.get(bucketOf(e)) ?? []), e]);
    const review: Record<string, number> = {};
    for (const e of events) review[e.review.status] = (review[e.review.status] ?? 0) + 1;
    const index = { theatres: [...buckets].map(([id, l]) => ({ id, file: `events-${id}.json`, count: l.length })), review, total: events.length };
    return { index, buckets };
  }));
  await page.route(DATA_FILES, async (route) => {
    const url = new URL(route.request().url());
    const file = url.pathname.split('/').pop()!;
    onRequest?.(file);
    const { index, buckets } = await build(url.origin);
    if (file === 'index.json') return route.fulfill({ json: index });
    const list = buckets.get(file.replace(/^events-|\.json$/g, ''));
    return list ? route.fulfill({ json: list }) : route.fulfill({ status: 404, body: 'not found' });
  });
}

/** The slice of Playwright's Route that the tests' fixture callbacks use, so they read as before the data was split per theatre. */
export interface FixtureRoute { fetch(): Promise<{ json(): Promise<Ev[]> }>; fulfill(o: { json: Ev[]; response?: unknown }): Promise<void> }

/**
 * Replaces the app's event data with whatever `fixture` builds from the real records. `fixture` is written like the old
 * single-file events route callbacks: `route.fetch().json()` gives every real event (all theatres) and
 * `route.fulfill({ json })` supplies the replacement list.
 */
export function routeEvents(page: Page, fixture: (route: FixtureRoute) => Promise<void>, onRequest?: (file: string) => void) {
  return serveEvents(page, async (origin) => {
    const idx = await (await page.request.get(`${origin}/data/index.json`)).json();
    const real = (await Promise.all(idx.theatres.map(async (t: { file: string }) => (await page.request.get(`${origin}/data/${t.file}`)).json()))).flat() as Ev[];
    let out: Ev[] = real;
    await fixture({ fetch: async () => ({ json: async () => structuredClone(real) }), fulfill: async (o) => { out = o.json; } });
    return out;
  }, onRequest);
}
