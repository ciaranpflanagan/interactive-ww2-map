/**
 * Compiles data/ into public/data/*.json consumed by the app. Output is gitignored.
 *
 * Events are split per theatre so the first load stays small:
 *   index.json              theatres present (id, file, count) plus review-status totals; always fetched first
 *   events-<theatre>.json   the events of one theatre, fetched on demand
 *   events-unassigned.json  events with no `theatre` (the validator warns about them); the app loads it with "All theatres"
 *   sources.json            the source register
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, EVENTS_DIR, SOURCES_DIR, SERIES_DIR, readJsonDir, type EventRecord, type SourceRecord, type SeriesRecord } from './lib.ts';

export const UNASSIGNED = 'unassigned';

const out = join(ROOT, 'public/data');
mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) if (/^(events.*|series.*|index)\.json$/.test(f)) rmSync(join(out, f)); // no stale files from earlier builds
const events = readJsonDir<EventRecord>(EVENTS_DIR).map((x) => x.data)
  .sort((a, b) => a.time.start.localeCompare(b.time.start) || a.id.localeCompare(b.id));
const sources = Object.fromEntries(readJsonDir<SourceRecord>(SOURCES_DIR).map((x) => [x.data.id, x.data]));

const buckets = new Map<string, EventRecord[]>();
for (const e of events) {
  const id = e.theatre ?? UNASSIGNED;
  buckets.set(id, [...(buckets.get(id) ?? []), e]);
}
const review: Record<string, number> = {};
for (const e of events) review[e.review.status] = (review[e.review.status] ?? 0) + 1;

const theatres = [...buckets].map(([id, list]) => {
  const file = `events-${id}.json`;
  writeFileSync(join(out, file), JSON.stringify(list));
  return { id, file, count: list.length };
});
// Series files, one per theatre that has any: the chart beside the timeline fetches `series[theatre]` when that theatre is picked.
const series: Record<string, string> = {};
const bySeriesTheatre = new Map<string, SeriesRecord[]>();
for (const { data } of readJsonDir<SeriesRecord>(SERIES_DIR)) bySeriesTheatre.set(data.theatre, [...(bySeriesTheatre.get(data.theatre) ?? []), data]);
for (const [theatre, list] of bySeriesTheatre) { series[theatre] = `series-${theatre}.json`; writeFileSync(join(out, series[theatre]), JSON.stringify(list)); }
writeFileSync(join(out, 'index.json'), JSON.stringify({ theatres, review, total: events.length, series }));
writeFileSync(join(out, 'sources.json'), JSON.stringify(sources));
console.log(`built ${events.length} events in ${theatres.length} theatre file(s) (${theatres.map((t) => `${t.id}:${t.count}`).join(', ')}), ${Object.keys(sources).length} sources -> public/data/`);
