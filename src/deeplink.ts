import { BASEMAPS, type Basemap } from './basemap';

/** App state that lives in the URL query string. Every field is optional; invalid values are dropped. */
export interface LinkState {
  event?: string;
  date?: string; // YYYY-MM-DD
  z?: number;
  lat?: number;
  lon?: number;
  basemap?: Basemap;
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
  const date = q.get('date');
  if (date && isValidDate(date)) out.date = date;
  const z = num(q.get('z'), 0, 22), lat = num(q.get('lat'), -90, 90), lon = num(q.get('lon'), -180, 180);
  if (z !== undefined) out.z = z;
  if (lat !== undefined && lon !== undefined) { out.lat = lat; out.lon = lon; } // a centre needs both
  const basemap = q.get('basemap');
  const known = BASEMAPS.find((b) => b.id === basemap);
  if (known) out.basemap = known.id;
  return out;
}

const round = (n: number, p: number) => String(Number(n.toFixed(p)));

export function buildSearch(s: LinkState): string {
  const q = new URLSearchParams();
  if (s.event) q.set('event', s.event);
  if (s.date) q.set('date', s.date);
  if (s.z !== undefined) q.set('z', round(s.z, 2));
  if (s.lat !== undefined && s.lon !== undefined) { q.set('lat', round(s.lat, 4)); q.set('lon', round(s.lon, 4)); }
  if (s.basemap) q.set('basemap', s.basemap);
  const str = q.toString();
  return str ? `?${str}` : '';
}
