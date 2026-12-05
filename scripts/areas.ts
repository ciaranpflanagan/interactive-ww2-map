/** Structural validation of an event's timed `areas`. Returns a list of problems; empty means valid. The schema checks shape and cites. */
import { validSpan } from '../src/areas.ts';
import { geometryErrors } from './geometry.ts';

export function areaErrors(areas: { shape: { type: string; coordinates: unknown }; valid: { from: string; to: string } }[]): string[] {
  const out: string[] = [];
  areas.forEach((a, i) => {
    const [from, to] = validSpan(a.valid);
    if (Number.isNaN(from)) out.push(`[${i}].valid.from "${a.valid.from}" is not a valid date`);
    if (Number.isNaN(to)) out.push(`[${i}].valid.to "${a.valid.to}" is not a valid date`);
    if (from > to) out.push(`[${i}].valid.from "${a.valid.from}" must not be later than valid.to "${a.valid.to}"`);
    geometryErrors(a.shape).forEach((m) => out.push(`[${i}].shape.${m}`));
  });
  return out;
}
