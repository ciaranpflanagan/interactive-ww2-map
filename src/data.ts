import type { Source, WW2Event } from './types';

/** `public/data/index.json`, written by scripts/build-data.ts. Only theatres that hold events are listed. */
export interface DataIndex {
  theatres: { id: string; file: string; count: number }[];
  review: Record<string, number>;
  total: number;
}

/** Events with no theatre are compiled into this file; the app loads it with "All theatres". */
export const UNASSIGNED = 'unassigned';

const getJson = <T,>(url: string): Promise<T> =>
  fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return r.json() as Promise<T>; });

export const fetchIndex = () => getJson<DataIndex>('data/index.json');
export const fetchSources = () => getJson<Record<string, Source>>('data/sources.json');
export const fetchTheatre = (file: string) => getJson<WW2Event[]>(`data/${file}`);

/** `public/data/changelog.json`, written by scripts/build-changelog.ts. */
export interface Changelog { timezone: string; days: { date: string; items: { sha: string; pr?: number; summary: string }[] }[] }
export const fetchChangelog = () => getJson<Changelog>('data/changelog.json');
