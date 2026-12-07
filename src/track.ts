import type { Cite } from './types';

/** A timed route: each vertex carries the time the source gives for it. Mirrors `track` in schema/event.schema.json. */
export interface TrackPoint { at: string; coordinates: [number, number]; cite: Cite[] }
export interface Track { accuracy: string; points: TrackPoint[] }

/** Milliseconds since the epoch for an `at` value. A bare date is 00:00 UTC; a datetime without a zone is read as UTC. */
export function atMs(at: string): number {
  if (at.length === 10) return Date.UTC(+at.slice(0, 4), +at.slice(5, 7) - 1, +at.slice(8, 10));
  return Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(at) ? at : `${at}Z`);
}

/** Time represented by a whole timeline day: its last millisecond, so a track point dated that day counts as reached. */
export const endOfDay = (dayMs: number) => dayMs + 86_400_000 - 1;

const wrap = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

/** Linear position between two vertices. Longitude takes the short way round, so a leg over the antimeridian does not cross the world. */
function lerp(a: [number, number], b: [number, number], f: number): [number, number] {
  let dlon = b[0] - a[0];
  if (dlon > 180) dlon -= 360; else if (dlon < -180) dlon += 360;
  return [wrap(a[0] + dlon * f), a[1] + (b[1] - a[1]) * f];
}

export interface TrackProgress {
  /** 'before': nothing drawn yet. 'under way': partly drawn. 'finished': fully drawn. */
  state: 'before' | 'under way' | 'finished';
  /** Vertices reached so far, followed by the interpolated current position while under way. */
  drawn: [number, number][];
  /** The rest of the route, starting at the current position (empty once finished). */
  rest: [number, number][];
  /** Where the track is at time `t`, or null before the first point. */
  position: [number, number] | null;
}

/** How much of a track has been travelled by time `t` (ms). Works at any resolution: days or hours. */
export function trackProgress(points: Pick<TrackPoint, 'at' | 'coordinates'>[], t: number): TrackProgress {
  const times = points.map((p) => atMs(p.at));
  const all = points.map((p) => p.coordinates);
  if (t < times[0]) return { state: 'before', drawn: [], rest: all, position: null };
  const last = points.length - 1;
  if (t >= times[last]) return { state: 'finished', drawn: all, rest: [], position: all[last] };
  let i = 0;
  while (times[i + 1] <= t) i++; // times[i] <= t < times[i + 1]
  const here = lerp(all[i], all[i + 1], (t - times[i]) / (times[i + 1] - times[i]));
  return { state: 'under way', drawn: [...all.slice(0, i + 1), here], rest: [here, ...all.slice(i + 1)], position: here };
}

/** Makes a line continuous in longitude: each vertex is shifted by whole turns so it lies within 180° of the one before.
 *  A leg from 170°E to 170°W becomes 170 → 190, a short line over the antimeridian (MapLibre draws the copy of the world it lands in).
 *  Data stays in [-180, 180]; only what is drawn is unwrapped. */
export function unwrapLine(coords: [number, number][]): [number, number][] {
  let shift = 0;
  return coords.map((c, i) => {
    if (i > 0) {
      const d = c[0] + shift - (coords[i - 1][0] + shift);
      if (d > 180) shift -= 360; else if (d < -180) shift += 360;
    }
    return [c[0] + shift, c[1]];
  });
}

/** `unwrapLine` applied to every ring or line of a GeoJSON geometry (Polygon, MultiPolygon, LineString, MultiLineString); other geometries pass through. */
export function unwrapGeometry<G extends { type: string; coordinates?: unknown }>(g: G): G {
  const ring = (r: unknown) => unwrapLine(r as [number, number][]);
  switch (g.type) {
    case 'LineString': return { ...g, coordinates: ring(g.coordinates) };
    case 'Polygon': case 'MultiLineString': return { ...g, coordinates: (g.coordinates as unknown[]).map(ring) };
    case 'MultiPolygon': return { ...g, coordinates: (g.coordinates as unknown[][]).map((poly) => poly.map(ring)) };
    default: return g;
  }
}
