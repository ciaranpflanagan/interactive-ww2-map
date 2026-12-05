/**
 * Data gate. Fails (exit 1) on any violation. Run in CI on every PR.
 *  - schema validity (schema/*.schema.json)
 *  - file name == id
 *  - every cite references an existing source
 *  - parents exist, no cycles
 *  - time window inside WW2 (schema) and start <= end
 *  - approved records name a reviewer and date
 *  - images: at most one hero, upload.wikimedia.org src, allowed licences
 *  - track points are in time order and valid coordinates
 *  - timed areas: valid.from <= valid.to, shapes are valid polygons
 *  - geometry is structurally valid GeoJSON per type; coordinates are plausible [lon, lat]
 */
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { geometryErrors } from './geometry.ts';
import { trackErrors } from './track.ts';
import { areaErrors } from './areas.ts';
import { ROOT, EVENTS_DIR, SOURCES_DIR, SERIES_DIR, readJsonDir, allCites, type EventRecord, type SourceRecord, type SeriesRecord } from './lib.ts';

const IMAGE_LICENSES = ['Public domain', 'CC0', 'CC BY 4.0', 'CC BY-SA 4.0', 'CC BY 3.0', 'CC BY-SA 3.0', 'CC BY-SA 2.0'];

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);
const vEvent = ajv.compile(JSON.parse(readFileSync(join(ROOT, 'schema/event.schema.json'), 'utf8')));
const vSource = ajv.compile(JSON.parse(readFileSync(join(ROOT, 'schema/source.schema.json'), 'utf8')));
const vSeries = ajv.compile(JSON.parse(readFileSync(join(ROOT, 'schema/series.schema.json'), 'utf8')));

const errors: string[] = [];
const err = (file: string, msg: string) => errors.push(`${file}: ${msg}`);

const sources = readJsonDir<SourceRecord>(SOURCES_DIR);
const sourceIds = new Set<string>();
for (const { file, data } of sources) {
  if (!vSource(data)) vSource.errors!.forEach((e) => err(`sources/${file}`, `${e.instancePath} ${e.message}`));
  if (data.id !== file) err(`sources/${file}`, `id "${data.id}" must equal file name`);
  sourceIds.add(data.id);
}

const events = readJsonDir<EventRecord>(EVENTS_DIR);
const byId = new Map<string, EventRecord>();
for (const { file, data } of events) {
  const f = `events/${file}`;
  if (!vEvent(data)) { vEvent.errors!.forEach((e) => err(f, `${e.instancePath} ${e.message}`)); continue; }
  if (data.id !== file) err(f, `id "${data.id}" must equal file name`);
  if (byId.has(data.id)) err(f, `duplicate id`);
  byId.set(data.id, data);

  for (const { path, cite } of allCites(data)) {
    if (!sourceIds.has(cite.source)) err(f, `${path} cites unknown source "${cite.source}" (add data/sources/${cite.source}.json)`);
  }
  if (data.time.end && data.time.end < data.time.start) err(f, `time.end before time.start`);
  if (data.review.status === 'approved' && (!data.review.by || !data.review.date)) err(f, `approved records need review.by and review.date`);
  if (data.zoom.max !== undefined && data.zoom.max < data.zoom.min) err(f, `zoom.max < zoom.min`);

  type Img = { src: string; license: string; filePage: string; hero?: boolean };
  const imageErrors = (images: Img[], at: string) => {
    if (images.filter((im) => im.hero).length > 1) err(f, `${at}images: at most one image may have hero: true`);
    images.forEach((im, i) => {
      let host = '';
      try { host = new URL(im.src).host; } catch { /* reported below */ }
      if (host !== 'upload.wikimedia.org') err(f, `${at}images[${i}].src must be on upload.wikimedia.org`);
      if (!IMAGE_LICENSES.includes(im.license)) err(f, `${at}images[${i}].license "${im.license}" is not allowed (${IMAGE_LICENSES.join(', ')})`);
      try { if (new URL(im.filePage).host !== 'commons.wikimedia.org') throw 0; } catch { err(f, `${at}images[${i}].filePage must be a commons.wikimedia.org file page`); }
    });
  };
  imageErrors((data as { images?: Img[] }).images ?? [], '');
  ((data as { modern?: { images?: Img[] }[] }).modern ?? []).forEach((m, i) => imageErrors(m.images ?? [], `modern[${i}].`));

  geometryErrors(data.geometry).forEach((m) => err(f, `geometry.${m}`));
  if (data.track) trackErrors(data.track).forEach((m) => err(f, `track.${m}`));
  if (data.areas) areaErrors(data.areas).forEach((m) => err(f, `areas.${m}`));
  const pts: number[][] = [];
  const collect = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') pts.push(c as number[]);
    else if (Array.isArray(c)) c.forEach(collect);
  };
  collect(data.geometry.coordinates);
  data.modern?.forEach((m) => pts.push(m.coordinates));
  if (pts.length === 0) err(f, `geometry has no coordinates`);
  for (const [lon, lat] of pts) {
    if (!(lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90)) err(f, `invalid coordinate [${lon}, ${lat}] (GeoJSON is [lon, lat])`);
  }
}

for (const e of byId.values()) {
  if (e.parent && !byId.has(e.parent)) err(`events/${e.id}`, `parent "${e.parent}" does not exist`);
  const seen = new Set<string>();
  for (let cur: EventRecord | undefined = e; cur?.parent; cur = byId.get(cur.parent)) {
    if (seen.has(cur.id)) { err(`events/${e.id}`, `parent cycle`); break; }
    seen.add(cur.id);
  }
}

// Series (data/series/*.json): schema, id == file name, known sources, unique months, low <= value <= high.
for (const { file, data } of readJsonDir<SeriesRecord>(SERIES_DIR)) {
  const f = `series/${file}`;
  if (!vSeries(data)) { vSeries.errors!.forEach((e) => err(f, `${e.instancePath} ${e.message}`)); continue; }
  if (data.id !== file) err(f, `id "${data.id}" must equal file name`);
  for (const s of data.series) {
    const months = new Set<string>();
    for (const p of s.points) {
      const at = `${s.id} ${p.month}`;
      if (months.has(p.month)) err(f, `${at}: duplicate month`);
      months.add(p.month);
      for (const c of p.cite) if (!sourceIds.has(c.source)) err(f, `${at} cites unknown source "${c.source}"`);
      if ((p.low !== undefined && p.low > p.value) || (p.high !== undefined && p.high < p.value)) err(f, `${at}: value outside low..high`);
    }
  }
}

const noTheatre = [...byId.values()].filter((e) => !e.theatre).map((e) => e.id);
if (noTheatre.length) console.warn(`! ${noTheatre.length} event(s) have no theatre, so they show only under "All theatres": ${noTheatre.slice(0, 10).join(', ')}${noTheatre.length > 10 ? ', …' : ''}`);

const counts = { unreviewed: 0, 'agent-checked': 0, approved: 0 } as Record<string, number>;
byId.forEach((e) => counts[e.review.status]++);
if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join('\n'));
  console.error(`\n${errors.length} problem(s).`);
  process.exit(1);
}
console.log(`✓ ${byId.size} events, ${sourceIds.size} sources valid. Review status: ${JSON.stringify(counts)}`);
