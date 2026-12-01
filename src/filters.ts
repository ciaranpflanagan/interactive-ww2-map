import type { ReviewStatus, WW2Event } from './types';

export const SIDES = ['allied', 'axis'] as const;
export const STATUSES: ReviewStatus[] = ['unreviewed', 'agent-checked', 'approved'];
export type Side = (typeof SIDES)[number];

/** Each list is an OR within its group; the groups combine with AND. An empty list means "no restriction". */
export interface Filters { kind: string[]; side: Side[]; status: ReviewStatus[] }
export const NO_FILTERS: Filters = { kind: [], side: [], status: [] };
export const isFiltered = (f: Filters) => f.kind.length + f.side.length + f.status.length > 0;

/** An event has a side only where its participants give one (allied/axis). Participants marked "other" don't count. */
export const hasSide = (e: WW2Event) => !!e.participants?.some((p) => (SIDES as readonly string[]).includes(p.side));

export function matches(e: WW2Event, f: Filters): boolean {
  if (f.kind.length && !f.kind.includes(e.kind)) return false;
  if (f.status.length && !f.status.includes(e.review.status)) return false;
  if (f.side.length && !e.participants?.some((p) => (f.side as string[]).includes(p.side))) return false;
  return true;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Name search: names that start with the query come first. */
export function searchEvents(events: WW2Event[], query: string): WW2Event[] {
  const q = fold(query.trim());
  if (!q) return [];
  const hits = events.filter((e) => fold(e.name).includes(q));
  const rank = (e: WW2Event) => (fold(e.name).startsWith(q) ? 0 : 1);
  return hits.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
