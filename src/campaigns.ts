import type { WW2Event } from './types';
import { span, DAY } from './time';

/** A campaign is a top-level (no parent) operation or campaign event with a dated range of at least a week. Derived from the data, never listed by hand. */
export interface Campaign { id: string; name: string; start: number; end: number; bounds: [number, number, number, number] }

const MIN_DAYS = 7;
const points = (c: unknown, out: [number, number][] = []): [number, number][] => {
  if (Array.isArray(c) && typeof c[0] === 'number') out.push([c[0] as number, c[1] as number]);
  else if (Array.isArray(c)) c.forEach((x) => points(x, out));
  return out;
};

export function deriveCampaigns(events: WW2Event[]): Campaign[] {
  const kids = new Map<string, WW2Event[]>();
  for (const e of events) if (e.parent) kids.set(e.parent, [...(kids.get(e.parent) ?? []), e]);
  const desc = (id: string): WW2Event[] => (kids.get(id) ?? []).flatMap((k) => [k, ...desc(k.id)]);
  const out: Campaign[] = [];
  for (const e of events) {
    if (e.parent || (e.kind !== 'operation' && e.kind !== 'campaign') || !e.time.end) continue;
    const [start, end] = span(e);
    if ((end - start) / DAY < MIN_DAYS) continue;
    // Extent: the campaign's own geometry plus everything beneath it in the event tree.
    const pts = [e, ...desc(e.id)].flatMap((x) => points(x.geometry.coordinates));
    const lons = pts.map((p) => p[0]), lats = pts.map((p) => p[1]);
    out.push({ id: e.id, name: e.name, start, end, bounds: [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)] });
  }
  return out.sort((a, b) => a.start - b.start || a.name.localeCompare(b.name));
}
