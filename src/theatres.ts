import type { WW2Event } from './types';

/** Theatre ids mirror the `theatre` enum in schema/event.schema.json (and THEATRES in scripts/wikidata-lib.ts). */
export const THEATRES = [
  { id: 'western-europe', label: 'Western Europe', center: [-0.7, 49.2], zoom: 7 },
  { id: 'eastern-front', label: 'Eastern Front', center: [37, 52], zoom: 4 },
  { id: 'mediterranean-north-africa', label: 'Mediterranean and North Africa', center: [15, 35], zoom: 4 },
  { id: 'pacific', label: 'Pacific', center: [150, 12], zoom: 2.5 },
  { id: 'atlantic', label: 'Atlantic', center: [-35, 45], zoom: 3 },
  { id: 'other', label: 'Other', center: [20, 30], zoom: 2 },
] as const satisfies readonly { id: string; label: string; center: readonly [number, number]; zoom: number }[];

export type TheatreId = (typeof THEATRES)[number]['id'];
/** `all` shows every event, including any with no theatre set. */
export type TheatreChoice = TheatreId | 'all';
export const ALL_VIEW = { label: 'All theatres', center: [10, 30] as [number, number], zoom: 2 };
export const DEFAULT_THEATRE: TheatreChoice = 'western-europe'; // Normandy stays the first view until the whole-war import lands

export const isTheatreChoice = (s: string): s is TheatreChoice => s === 'all' || THEATRES.some((t) => t.id === s);

export function theatreView(c: TheatreChoice): { label: string; center: [number, number]; zoom: number } {
  if (c === 'all') return ALL_VIEW;
  const t = THEATRES.find((x) => x.id === c)!;
  return { label: t.label, center: [...t.center], zoom: t.zoom };
}

export const inTheatre = (e: WW2Event, c: TheatreChoice) => c === 'all' || e.theatre === c;

/** "1944" or "1939–45", from the years the theatre's events actually cover. */
export function yearsLabel(events: WW2Event[]): string {
  const ys = events.flatMap((e) => [+e.time.start.slice(0, 4), +(e.time.end ?? e.time.start).slice(0, 4)]);
  if (!ys.length) return '';
  const a = Math.min(...ys), b = Math.max(...ys);
  return a === b ? String(a) : `${a}–${String(b).slice(2)}`;
}

/** Scope label under the title: derived from the chosen theatre and the data it holds, never hard-coded. */
export function scopeLabel(c: TheatreChoice, events: WW2Event[]): string {
  const { label } = theatreView(c);
  const years = yearsLabel(events.filter((e) => inTheatre(e, c)));
  return years ? `${label}, ${years}` : label;
}
