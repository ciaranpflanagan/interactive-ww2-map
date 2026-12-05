import type { Track } from './track';
import type { TimedArea } from './areas';
// Mirrors schema/event.schema.json. The schema is the source of truth.
export interface Cite { source: string; locator?: string; quote?: string }
export interface Fact { label: string; value: string; low?: number; high?: number; side?: string; disputed?: boolean; cite: Cite[] }
export type ReviewStatus = 'unreviewed' | 'agent-checked' | 'approved';
export interface WW2Event {
  id: string; name: string; kind: string; theatre?: string; parent?: string; wikidata?: string; wikipedia?: string;
  zoom: { min: number; max?: number };
  review: { status: ReviewStatus; by?: string; date?: string; notes?: string };
  time: { start: string; end?: string; precision: string; cite: Cite[] };
  geometry: { type: 'Point' | 'LineString' | 'Polygon' | 'MultiPolygon'; coordinates: unknown; accuracy: string; cite: Cite[] };
  track?: Track;
  areas?: TimedArea[];
  summary: { text: string; cite: Cite[] };
  facts?: Fact[];
  participants?: { name: string; side: string; role?: string; cite: Cite[] }[];
  images?: EventImage[];
  modern?: { name: string; kind: string; coordinates: [number, number]; osm?: string; url?: string; cite: Cite[]; facts?: Fact[]; images?: EventImage[] }[];
}
export const IMAGE_LICENSES = ['Public domain', 'CC0', 'CC BY 4.0', 'CC BY-SA 4.0', 'CC BY 3.0', 'CC BY-SA 3.0', 'CC BY-SA 2.0'] as const;
export interface EventImage {
  src: string; alt: string; caption: string; credit: string; license: (typeof IMAGE_LICENSES)[number];
  filePage: string; hero?: boolean; cite: Cite[];
}
export interface Source { id: string; title: string; type: string; license: string; url?: string; author?: string; publisher?: string; year?: number; notes?: string }

// Mirrors schema/series.schema.json.
export interface SeriesPoint { month: string; value: number; low?: number; high?: number; disputed?: boolean; cite: { source: string; locator?: string; quote: string }[] }
export interface SeriesFile {
  id: string; theatre: string; title: string; review: { status: ReviewStatus; notes?: string };
  series: { id: string; label: string; unit: string; points: SeriesPoint[] }[];
}
