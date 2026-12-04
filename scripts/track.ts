/** Structural validation of an event's `track` (timed route). Returns a list of problems; empty means valid. The schema checks shape and cites. */
import { atMs } from '../src/track.ts';

export function trackErrors(track: { points: { at: string; coordinates: number[] }[] }): string[] {
  const out: string[] = [];
  track.points.forEach((p, i) => {
    if (Number.isNaN(atMs(p.at))) out.push(`points[${i}].at "${p.at}" is not a valid date`);
    const [lon, lat] = p.coordinates;
    if (!(lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90)) out.push(`points[${i}]: invalid coordinate [${lon}, ${lat}] (GeoJSON is [lon, lat])`);
    if (i > 0 && !(atMs(p.at) > atMs(track.points[i - 1].at))) out.push(`points[${i}].at "${p.at}" must be later than points[${i - 1}].at "${track.points[i - 1].at}"`);
  });
  return out;
}
