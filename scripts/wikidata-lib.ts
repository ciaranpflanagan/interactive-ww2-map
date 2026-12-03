/**
 * Pure helpers for the Wikidata importer (no network, no file writes), so they can be unit-tested
 * with fixtures. See import-wikidata.ts for the CLI.
 */
import type { EventRecord } from './lib.ts';

export type Row = Record<string, { value: string } | undefined>;

/** The theatres the importer assigns. Keep in step with the picker in the app (#102). */
export const THEATRES = ['western-europe', 'eastern-front', 'mediterranean-north-africa', 'pacific', 'atlantic', 'other'] as const;
export type Theatre = (typeof THEATRES)[number];

/**
 * Wikidata items that mark a theatre. A record's theatre is that of the nearest of these reached by
 * walking its part-of (P361) chain. Every QID was looked up on wikidata.org (wbsearchentities) for
 * this script, not written from memory; the label is the item's English label there.
 */
export const THEATRE_ROOTS: { qid: string; label: string; theatre: Theatre }[] = [
  { qid: 'Q218678', label: 'North African campaign', theatre: 'mediterranean-north-africa' },
  { qid: 'Q162333', label: 'Italian Campaign', theatre: 'mediterranean-north-africa' },
  { qid: 'Q1548238', label: 'Mediterranean Theater of Operations', theatre: 'mediterranean-north-africa' },
  { qid: 'Q216184', label: 'Western Front (World War II)', theatre: 'western-europe' },
  { qid: 'Q189266', label: 'Eastern Front (World War II)', theatre: 'eastern-front' },
  { qid: 'Q715314', label: 'China Burma India Theater', theatre: 'pacific' },
  { qid: 'Q524272', label: 'South-East Asian theater of World War II', theatre: 'pacific' },
  { qid: 'Q184425', label: 'Pacific War', theatre: 'pacific' },
  { qid: 'Q157627', label: 'Battle of the Atlantic', theatre: 'atlantic' },
];
/** World War II itself: anything below it that no theatre root reaches is placed by region. */
export const WW2_QID = 'Q362';

/** Fallback: coarse [west, south, east, north] boxes, tested in order (first hit wins). */
export const REGION_BOXES: { theatre: Theatre; box: [number, number, number, number] }[] = [
  { theatre: 'mediterranean-north-africa', box: [-17, 0, 50, 37.5] }, // North Africa, Levant, Mediterranean islands, Italy south of ~37.5N
  { theatre: 'western-europe', box: [-12, 36, 17, 71] }, // Iberia, France, Low Countries, Britain, Scandinavia, Germany west of ~17E
  { theatre: 'eastern-front', box: [17, 36, 70, 72] }, // Central/Eastern Europe, Balkans, USSR
  { theatre: 'pacific', box: [70, -50, 180, 60] }, // Asia-Pacific east of 70E
  { theatre: 'pacific', box: [-180, -50, -100, 75] }, // Aleutians, Hawaii, Americas' Pacific side
  { theatre: 'atlantic', box: [-80, -60, -12, 75] }, // open Atlantic
];

export function theatreByRegion(lon: number, lat: number): Theatre {
  for (const { theatre, box: [w, s, e, n] } of REGION_BOXES) if (lon >= w && lon <= e && lat >= s && lat <= n) return theatre;
  return 'other';
}

export type PartGraph = Map<string, Set<string>>;

/**
 * Theatre from the part-of chain: breadth-first up P361 edges, so the nearest theatre root wins
 * (ties go to the root listed first in THEATRE_ROOTS). `via` is the root reached, or undefined
 * when the chain reaches none and the region fallback decided.
 */
export function assignTheatre(qid: string, parts: PartGraph, lonLat: [number, number]): { theatre: Theatre; via?: string } {
  const rootOf = new Map(THEATRE_ROOTS.map((r, i) => [r.qid, { ...r, i }]));
  const seen = new Set([qid]);
  let frontier = [qid];
  while (frontier.length) {
    const hits = frontier.filter((q) => rootOf.has(q)).sort((a, b) => rootOf.get(a)!.i - rootOf.get(b)!.i);
    if (hits.length) return { theatre: rootOf.get(hits[0])!.theatre, via: hits[0] };
    const next: string[] = [];
    for (const q of frontier) for (const p of parts.get(q) ?? []) if (!seen.has(p)) { seen.add(p); next.push(p); }
    frontier = next;
  }
  return { theatre: theatreByRegion(lonLat[0], lonLat[1]) };
}

export const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const PREC: Record<string, string> = { '11': 'day', '10': 'month' }; // coarser than month is not useful on a timeline
export const day = (t: string) => t.replace(/^\+/, '').slice(0, 10);
export const WINDOW = { start: '1939-09-01', end: '1945-09-02' };

const KIND: [string, EventRecord['kind']][] = [
  ['Q178561', 'battle'], ['Q645883', 'operation'], ['Q831663', 'operation'], ['Q1261499', 'naval'],
  ['Q2001676', 'operation' /* offensive */], ['Q3199915', 'atrocity'], ['Q40080', 'landing' /* beach: the D-Day beaches are typed as beaches */],
];
const ZOOM: Record<string, number> = { campaign: 4, operation: 5, naval: 5, battle: 7, landing: 8, airborne: 8, action: 10, atrocity: 10, other: 8 };

/** Structural check of the one geometry the importer writes (a GeoJSON Point, [lon, lat]). */
export function pointErrors(c: unknown): string[] {
  if (!Array.isArray(c) || c.length !== 2 || !c.every((n) => typeof n === 'number' && Number.isFinite(n))) return ['expected [lon, lat]'];
  const [lon, lat] = c as number[];
  return lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90 ? [] : [`[${lon}, ${lat}] out of range (GeoJSON is [lon, lat])`];
}

export const ent = (v?: { value: string }) => v?.value.split('/').pop();

export interface Entity {
  qid: string; row: Row; types: Set<string>;
}

/** Collapse many rows (one per type/coordinate/date combination) to one entity per QID: first statement wins. */
export function collapse(rows: Row[]): Map<string, Entity> {
  const out = new Map<string, Entity>();
  for (const r of rows) {
    const qid = ent(r.e)!;
    let e = out.get(qid);
    if (!e) out.set(qid, (e = { qid, row: r, types: new Set() }));
    if (r.type) e.types.add(ent(r.type)!);
  }
  return out;
}

export type SkipReason = 'no English label' | 'no coordinates' | 'no day/month-precision date' | 'outside 1939-09-01..1945-09-02' | 'invalid coordinates'
  | 'already imported (wikidata QID present)' | 'file already exists';

/** Whether an entity can become a record at all (before dedupe against the repo). */
export function ineligible(e: Entity): SkipReason | undefined {
  const r = e.row;
  const id = r.eLabel ? slug(r.eLabel.value) : '';
  if (!id || /^q[0-9]+$/.test(id)) return 'no English label';
  if (!r.coord) return 'no coordinates';
  const startP = (r.startPrec ?? r.datePrec)?.value;
  const startT = r.start ?? r.date;
  if (!startT || !startP || !PREC[startP]) return 'no day/month-precision date';
  const d = day(startT.value);
  if (d < WINDOW.start || d > WINDOW.end) return 'outside 1939-09-01..1945-09-02';
  const [lon, lat] = r.coord.value.replace(/^Point\(|\)$/g, '').split(' ').map(Number);
  if (pointErrors([lon, lat]).length) return 'invalid coordinates';
  return undefined;
}

export interface Existing { qids: Map<string, string> /* wikidata QID -> record id */; ids: Set<string> }

export interface Planned { record: EventRecord; theatre: Theatre; via?: string; fellBack: boolean }
export interface Plan { planned: Planned[]; skipped: Record<string, number> }

/**
 * Turn entities + the part-of graph into the records to write, skipping anything already in the repo.
 * Pure: the caller does the file writes. Never plans an id that already exists.
 */
export function plan(entities: Map<string, Entity>, parts: PartGraph, existing: Existing): Plan {
  const skipped: Record<string, number> = {};
  const skip = (why: string) => { skipped[why] = (skipped[why] ?? 0) + 1; };

  // 1. who is eligible, and which ids they'd take (QID order makes ids stable between runs)
  const idByQ = new Map(existing.qids); // QIDs that will exist as records, curated or new
  const taken = new Set(existing.ids);
  const fresh: Entity[] = [];
  for (const q of [...entities.keys()].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))) {
    const e = entities.get(q)!;
    const bad = ineligible(e);
    if (bad) { skip(bad); continue; }
    if (existing.qids.has(q)) { skip('already imported (wikidata QID present)'); continue; }
    let id = slug(e.row.eLabel!.value);
    if (taken.has(id)) id = `${id}-${q.toLowerCase()}`; // same label, different entity
    if (taken.has(id)) { skip('file already exists'); continue; }
    taken.add(id); idByQ.set(q, id); fresh.push(e);
  }

  /** Nearest ancestor (breadth-first up P361) that is, or will be, a record. */
  const parentOf = (q: string): string | undefined => {
    const seen = new Set([q]); let frontier = [...(parts.get(q) ?? [])];
    while (frontier.length) {
      const next: string[] = [];
      for (const p of frontier) {
        if (seen.has(p)) continue;
        seen.add(p);
        if (idByQ.has(p)) return p;
        next.push(...(parts.get(p) ?? []));
      }
      frontier = next;
    }
  };
  const parentQ = new Map<string, string>();
  for (const e of fresh) { const p = parentOf(e.qid); if (p) parentQ.set(e.qid, p); }
  // Break any parent cycle (two items that are "part of" each other): the later QID drops its parent.
  for (const e of fresh) {
    const chain = new Set([e.qid]);
    for (let c = parentQ.get(e.qid); c; c = parentQ.get(c)) {
      if (chain.has(c)) { parentQ.delete(e.qid); break; }
      chain.add(c);
    }
  }

  const planned: Planned[] = [];
  for (const e of fresh) {
    const r = e.row; const q = e.qid; const id = idByQ.get(q)!;
    const [lon, lat] = r.coord!.value.replace(/^Point\(|\)$/g, '').split(' ').map(Number);
    const startT = (r.start ?? r.date)!; const startP = (r.startPrec ?? r.datePrec)!;
    const startProp = r.start ? 'P580' : 'P585';
    const endOk = r.end && PREC[r.endPrec!.value] && day(r.end.value) >= day(startT.value) && day(r.end.value) <= WINDOW.end;
    const kind = KIND.find(([t]) => e.types.has(t))?.[1] ?? 'other';
    const { theatre, via } = assignTheatre(q, parts, [lon, lat]);
    const viaLabel = via ? THEATRE_ROOTS.find((t) => t.qid === via)!.label : undefined;
    const parent = parentQ.get(q);
    const rec: EventRecord = {
      id, name: r.eLabel!.value, kind,
      ...(parent ? { parent: idByQ.get(parent)! } : {}),
      wikidata: q,
      ...(r.article ? { wikipedia: r.article.value } : {}),
      zoom: { min: ZOOM[kind] },
      review: {
        status: 'unreviewed',
        // The schema has no theatre field (see #102), so the importer's theatre call is kept here, where #105 can read it.
        notes: `Imported from Wikidata. Single representative coordinate; dates and placement not yet verified against a primary or official source. Theatre: ${theatre} (${via ? `part-of chain reaches ${via} ${viaLabel}` : 'region fallback from coordinates'}).`,
      },
      time: {
        start: day(startT.value), ...(endOk ? { end: day(r.end!.value) } : {}),
        precision: PREC[startP.value],
        cite: [{ source: 'wikidata', locator: `${q} ${startProp}${endOk ? ' / P582' : ''}` }],
      },
      geometry: { type: 'Point', coordinates: [lon, lat], accuracy: 'representative', cite: [{ source: 'wikidata', locator: `${q} P625` }] },
      summary: { text: r.eDescription?.value ? r.eDescription.value[0].toUpperCase() + r.eDescription.value.slice(1) + '.' : r.eLabel!.value + '.', cite: [{ source: 'wikidata', locator: `${q} description` }] },
    };
    planned.push({ record: rec, theatre, via, fellBack: !via });
  }
  return { planned, skipped };
}
