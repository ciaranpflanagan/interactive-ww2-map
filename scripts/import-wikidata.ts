/**
 * Seeds coarse event records from Wikidata for the whole of WW2: every item that is (transitively)
 * "part of" World War II or of a theatre item, with coordinates and a day- or month-precision date.
 * Never overwrites an existing file, and skips any QID already present in data/events/.
 *
 *   npm run data:import-wikidata -- --dry-run            # report only: counts per theatre + samples, writes nothing
 *   npm run data:import-wikidata                         # write new records
 *   npm run data:import-wikidata -- Q8641370 Q3390891    # restrict to other roots (instead of the whole war)
 *   flags: --years=1942,1943   --samples=5   --theatre=western-europe   --exclude=Q1,Q2 (QIDs left to curated work)
 *
 * Imported records are review.status "unreviewed" and every field cites Wikidata with the exact
 * QID + property, so the provenance is visible in the app. Each record's theatre comes from its
 * part-of chain (THEATRE_ROOTS in wikidata-lib.ts), else from a coarse region box.
 *
 * Needs NODE_USE_ENV_PROXY=1 for fetch in Claude cloud sessions. Requests are spaced and retried on
 * HTTP 429/5xx (honouring Retry-After); a detail page that times out is split by date and retried.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EVENTS_DIR, EventRecord, readJsonDir } from './lib.ts';
import { THEATRE_ROOTS, THEATRES, WW2_QID, WINDOW, collapse, ent, plan, type Row, type PartGraph } from './wikidata-lib.ts';

const UA = 'interactive-ww2-map-importer/0.2 (https://github.com/ciaranpflanagan/interactive-ww2-map)';
const args = process.argv.slice(2);
const flag = (n: string) => args.find((a) => a.startsWith(`--${n}`))?.split('=')[1];
const DRY = args.includes('--dry-run');
const SAMPLES = Number(flag('samples') ?? 3);
const customRoots = args.filter((a) => /^Q\d+$/.test(a));
const ROOTS = customRoots.length ? customRoots : [WW2_QID, ...THEATRE_ROOTS.map((t) => t.qid)];
const THEATRE = flag('theatre');
const EXCLUDE = new Set((flag('exclude') ?? '').split(',').filter(Boolean));
const years = (flag('years')?.split(',').map(Number)) ?? [1939, 1940, 1941, 1942, 1943, 1944, 1945];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const GAP_MS = 1500;
let last = 0;

/** One SPARQL request: spaced from the previous one, retried with backoff on 429/5xx. Returns null on a query timeout. */
async function sparql(query: string, label: string): Promise<Row[] | null> {
  for (let attempt = 0; ; attempt++) {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    const res = await fetch('https://query.wikidata.org/sparql?query=' + encodeURIComponent(query), {
      headers: { Accept: 'application/sparql-results+json', 'User-Agent': UA },
    });
    if (res.ok) return (await res.json()).results.bindings;
    const body = await res.text();
    if (res.status === 500 && /TimeoutException|timeout/i.test(body)) return null;
    if ((res.status === 429 || res.status >= 500) && attempt < 5) {
      const retryAfter = Number(res.headers.get('retry-after'));
      const delay = Math.max(retryAfter ? retryAfter * 1000 : 0, 5000 * 2 ** attempt);
      console.error(`  ${label}: HTTP ${res.status}, retrying in ${Math.round(delay / 1000)}s (${attempt + 1}/5)`);
      await sleep(delay);
      continue;
    }
    throw new Error(`Wikidata ${res.status} for ${label}: ${body.slice(0, 200)}`);
  }
}

// 1. The part-of graph: lean (two columns), so one request per root is enough.
const parts: PartGraph = new Map();
for (const root of ROOTS) {
  const rows = await sparql(`SELECT ?e ?part WHERE { ?e wdt:P361* wd:${root} . ?e wdt:P361 ?part }`, `graph ${root}`);
  if (!rows) throw new Error(`part-of query for ${root} timed out`);
  for (const r of rows) {
    const e = ent(r.e)!;
    if (!parts.has(e)) parts.set(e, new Set());
    parts.get(e)!.add(ent(r.part)!);
  }
  console.error(`graph ${root}: ${rows.length} edges`);
}

// 2. The detail rows, paged by date range. A page that times out is bisected (down to a month).
const rootValues = ROOTS.map((q) => `wd:${q}`).join(' ');
const detail = (from: string, to: string) => `
SELECT ?e ?eLabel ?eDescription ?coord ?start ?startPrec ?end ?endPrec ?date ?datePrec ?article ?type WHERE {
  VALUES ?root { ${rootValues} }
  ?e wdt:P361+ ?root ; wdt:P625 ?coord .
  OPTIONAL { ?e p:P580/psv:P580 [ wikibase:timeValue ?start; wikibase:timePrecision ?startPrec ] }
  OPTIONAL { ?e p:P585/psv:P585 [ wikibase:timeValue ?date; wikibase:timePrecision ?datePrec ] }
  BIND(COALESCE(?start, ?date) AS ?when)
  FILTER(?when >= "${from}T00:00:00Z"^^xsd:dateTime && ?when < "${to}T00:00:00Z"^^xsd:dateTime)
  OPTIONAL { ?e p:P582/psv:P582 [ wikibase:timeValue ?end; wikibase:timePrecision ?endPrec ] }
  OPTIONAL { ?article schema:about ?e; schema:isPartOf <https://en.wikipedia.org/> }
  OPTIONAL { ?e wdt:P31 ?type }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

async function page(from: string, to: string): Promise<Row[]> {
  const rows = await sparql(detail(from, to), `details ${from}..${to}`);
  if (rows) { console.error(`details ${from}..${to}: ${rows.length} rows`); return rows; }
  const span = (Date.parse(to) - Date.parse(from)) / 864e5;
  if (span <= 28) throw new Error(`details ${from}..${to} still times out at ${span} days`);
  const mid = addDays(from, Math.floor(span / 2));
  console.error(`details ${from}..${to}: timed out, splitting at ${mid}`);
  return [...(await page(from, mid)), ...(await page(mid, to))];
}

const rows: Row[] = [];
for (const y of years) rows.push(...(await page(`${y}-01-01`, `${y + 1}-01-01`)));

// 3. Plan, deduping against what's already in the repo.
const existing = { qids: new Map<string, string>(), ids: new Set<string>() };
for (const { file, data } of readJsonDir<EventRecord>(EVENTS_DIR)) {
  existing.ids.add(file);
  if (data.wikidata) existing.qids.set(data.wikidata, file);
}
const { planned: allPlanned, skipped } = plan(collapse(rows), parts, existing);
const planned = allPlanned.filter((p) => (!THEATRE || p.theatre === THEATRE) && !EXCLUDE.has(p.record.wikidata ?? ''));
if (planned.length !== allPlanned.length) console.error(`filtered ${allPlanned.length - planned.length} records (theatre=${THEATRE ?? 'any'}, excluded QIDs=${[...EXCLUDE].join(' ') || '-'})`);

// 4. Report, then write unless --dry-run. Existing files are never overwritten.
const byTheatre = Object.fromEntries(THEATRES.map((t) => [t, { total: 0, viaChain: 0, viaRegion: 0 }]));
for (const p of planned) { const c = byTheatre[p.theatre]; c.total++; p.fellBack ? c.viaRegion++ : c.viaChain++; }
const fallbacks = planned.filter((p) => p.fellBack).length;

console.log(`${DRY ? 'DRY RUN (nothing written)' : 'Import'}: window ${WINDOW.start}..${WINDOW.end}, roots ${ROOTS.join(' ')}`);
console.log(`${planned.length} new records; ${fallbacks} fell back to the region box (${planned.length ? Math.round((100 * fallbacks) / planned.length) : 0}%); ${planned.filter((p) => p.record.parent).length} have a parent`);
console.log('\nPer theatre (total / via part-of chain / via region fallback):');
for (const t of THEATRES) console.log(`  ${t.padEnd(28)} ${String(byTheatre[t].total).padStart(5)} / ${byTheatre[t].viaChain} / ${byTheatre[t].viaRegion}`);
console.log('\nSkipped:', skipped);
console.log('\nSamples:');
for (const t of THEATRES) {
  for (const p of planned.filter((x) => x.theatre === t).slice(0, SAMPLES)) {
    const r = p.record;
    console.log(`  [${t}] ${r.id} | ${r.name} | ${r.kind} | ${r.time.start}${r.time.end ? '..' + r.time.end : ''} (${r.time.precision}) | ${JSON.stringify(r.geometry.coordinates)} | ${r.wikidata} | parent=${r.parent ?? '-'} | ${p.via ? 'via ' + p.via : 'region fallback'}`);
  }
}

if (!DRY) {
  let written = 0;
  for (const { record } of planned) {
    const file = join(EVENTS_DIR, `${record.id}.json`);
    if (existsSync(file)) continue; // belt and braces: plan() already avoids taken ids
    writeFileSync(file, JSON.stringify(record, null, 2) + '\n');
    written++;
  }
  console.log(`\nwrote ${written} files`);
}
