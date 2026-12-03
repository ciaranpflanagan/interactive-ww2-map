/** Prints what the first page load fetches (data only), before (one events.json) and after (index + current theatre), on a generated fixture. */
import { gzipSync } from 'node:zlib';
import { EVENTS_DIR, SOURCES_DIR, readJsonDir, type EventRecord, type SourceRecord } from './lib.ts';
import { generateEvents } from '../tests/helpers/fixture-events.ts';

const COUNT = Number(process.argv[2] ?? 5000);
const real = readJsonDir<EventRecord>(EVENTS_DIR).map((x) => x.data);
const sources = JSON.stringify(Object.fromEntries(readJsonDir<SourceRecord>(SOURCES_DIR).map((x) => [x.data.id, x.data])));
const template = real.find((e) => e.id === 'omaha-beach') ?? real[0];
const kb = (n: number) => `${(n / 1024).toFixed(0)} KB`;
const size = (...parts: string[]) => ({ raw: parts.reduce((a, p) => a + Buffer.byteLength(p), 0), gz: parts.reduce((a, p) => a + gzipSync(p).length, 0) });

for (const skeleton of [false, true]) {
  const events = generateEvents(COUNT, template, { skeleton });
  const by = (t: string) => events.filter((e) => e.theatre === t);
  const index = JSON.stringify({ theatres: [...new Set(events.map((e) => e.theatre ?? 'unassigned'))].map((id) => ({ id, file: `events-${id}.json`, count: 1 })), review: {}, total: events.length });
  const before = size(JSON.stringify(events), sources);
  const after = size(index, JSON.stringify(by('western-europe')), sources);
  console.log(`${COUNT} events, ${skeleton ? 'skeleton-sized records' : 'full-sized records (copies of omaha-beach)'}`);
  console.log(`  before: raw ${kb(before.raw)}, gzip ${kb(before.gz)}`);
  console.log(`  after : raw ${kb(after.raw)}, gzip ${kb(after.gz)}  (index + western-europe: ${by('western-europe').length} events + sources)`);
}
