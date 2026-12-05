import type { Cite } from './types';
import { atMs } from './track';
import { DAY } from './time';

/** An area that exists only for a time. Mirrors `areas` in schema/event.schema.json. */
export interface TimedArea {
  label?: string; accuracy: string;
  shape: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown; cite: Cite[] };
  valid: { from: string; to: string; cite: Cite[] };
}

/** The first and last millisecond an area applies. A bare date covers its whole day at either end. */
export function validSpan(valid: { from: string; to: string }): [number, number] {
  return [atMs(valid.from), valid.to.length === 10 ? atMs(valid.to) + DAY - 1 : atMs(valid.to)];
}

/** Whether the area applies at any moment of the timeline day starting at `day` (ms, 00:00 UTC). */
export function areaValidOn(a: { valid: { from: string; to: string } }, day: number): boolean {
  const [from, to] = validSpan(a.valid);
  return from <= day + DAY - 1 && day <= to;
}
