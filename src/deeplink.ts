import { BASEMAPS, isThen, type Basemap } from './basemap';
import { SIDES, STATUSES, type Side } from './filters';
import type { ReviewStatus } from './types';
import { isTheatreChoice, type TheatreChoice } from './theatres';

/** App state that lives in the URL query string. Every field is optional; invalid values are dropped. */
export interface LinkState {
  event?: string;
  theatre?: TheatreChoice;
  date?: string; // YYYY-MM-DD
  z?: number;
  lat?: number;
  lon?: number;
  basemap?: Basemap;
  then?: Basemap; // `?then=aerial-1950` turns the "Then and now" swipe on, with `basemap` as the "now" side
  split?: number; // divider position, percent of the map width
  kind?: string[];
  side?: Side[];
  status?: ReviewStatus[];
  panel?: 'changelog'; // `?view=changelog` opens the "What's new" dialog
}

const NUM = /^-?\d+(\.\d+)?$/;
const num = (v: string | null, min: number, max: number) => {
  if (v === null || !NUM.test(v.trim())) return undefined;
  const n = Number(v);
  return n >= min && n <= max ? n : undefined;
};

export const isValidDate = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

export function parseLink(search: string): LinkState {
  const q = new URLSearchParams(search);
  const out: LinkState = {};
  const event = q.get('event');
  if (event && /^[a-z0-9][a-z0-9-]*$/i.test(event) && event.length <= 200) out.event = event;
  const theatre = q.get('theatre');
  if (theatre && isTheatreChoice(theatre)) out.theatre = theatre;
  const date = q.get('date');
  if (date && isValidDate(date)) out.date = date;
  const z = num(q.get('z'), 0, 22), lat = num(q.get('lat'), -90, 90), lon = num(q.get('lon'), -180, 180);
  if (z !== undefined) out.z = z;
  if (lat !== undefined && lon !== undefined) { out.lat = lat; out.lon = lon; } // a centre needs both
  const basemap = q.get('basemap');
  const known = BASEMAPS.find((b) => b.id === basemap);
  if (known) out.basemap = known.id;
  const then = q.get('then');
  if (isThen(then)) {
    out.then = then;
    const split = num(q.get('split'), 0, 100);
    if (split !== undefined) out.split = split;
    if (out.basemap?.startsWith('aerial-')) out.basemap = 'map'; // the "now" side is the modern map
  }
  if (q.get('view') === 'changelog') out.panel = 'changelog';
  const list = (key: string) => [...new Set((q.get(key) ?? '').split(',').map((v) => v.trim()).filter(Boolean))];
  const kind = list('kind').filter((k) => /^[a-z0-9-]{1,40}$/.test(k)).slice(0, 30);
  const side = list('side').filter((v): v is Side => (SIDES as readonly string[]).includes(v));
  const status = list('status').filter((v): v is ReviewStatus => (STATUSES as string[]).includes(v));
  if (kind.length) out.kind = kind;
  if (side.length) out.side = side;
  if (status.length) out.status = status;
  return out;
}

const round = (n: number, p: number) => String(Number(n.toFixed(p)));

export function buildSearch(s: LinkState): string {
  const q = new URLSearchParams();
  if (s.event) q.set('event', s.event);
  if (s.theatre) q.set('theatre', s.theatre);
  if (s.date) q.set('date', s.date);
  if (s.z !== undefined) q.set('z', round(s.z, 2));
  if (s.lat !== undefined && s.lon !== undefined) { q.set('lat', round(s.lat, 4)); q.set('lon', round(s.lon, 4)); }
  if (s.basemap) q.set('basemap', s.basemap);
  if (s.then) { q.set('then', s.then); if (s.split !== undefined) q.set('split', round(s.split, 1)); }
  if (s.kind?.length) q.set('kind', s.kind.join(','));
  if (s.side?.length) q.set('side', s.side.join(','));
  if (s.status?.length) q.set('status', s.status.join(','));
  if (s.panel) q.set('view', s.panel);
  const str = q.toString().replace(/%2C/g, ','); // keep the lists readable: kind=landing,battle
  return str ? `?${str}` : '';
}
