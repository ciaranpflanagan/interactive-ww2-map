import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, Map as MLMap, MapLayerMouseEvent } from 'maplibre-gl';
// MapLibre v6 loads its worker as a separate ES module. Vite must emit it as an asset.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

maplibregl.setWorkerUrl(workerUrl);
import type { WW2Event } from '../types';
import { phase } from '../time';
import type { Theme } from '../theme';
import { basemapOption, type Basemap } from '../basemap';

// OpenFreeMap: free, no API key. Attribution is provided by the style itself.
// Positron (light) and dark are muted basemaps, so the event markers carry the colour; liberty competed with them.
const STYLE_LIGHT = import.meta.env.VITE_MAP_STYLE ?? 'https://tiles.openfreemap.org/styles/positron';
const STYLE_DARK = import.meta.env.VITE_MAP_STYLE ?? 'https://tiles.openfreemap.org/styles/dark';
const styleFor = (t: Theme) => (t === 'dark' ? STYLE_DARK : STYLE_LIGHT);
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const NORMANDY: [number, number] = [-0.7, 49.2];

interface Props { theme: Theme; basemap: Basemap; events: WW2Event[]; day: number; selectedId: string | null; onSelect: (id: string | null) => void }

function toFeatures(events: WW2Event[], day: number, zoom: number, selectedId: string | null): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: events.flatMap((e) => {
      const p = phase(e, day);
      const visibleAtZoom = zoom >= e.zoom.min - 0.5 && (e.zoom.max === undefined || zoom <= e.zoom.max);
      // Future events are hidden; past events stay as faint context. The selected event is always shown.
      if (e.id !== selectedId && (p === 'future' || !visibleAtZoom)) return [];
      return [{
        type: 'Feature' as const,
        id: e.id,
        geometry: e.geometry as GeoJSON.Geometry,
        properties: { id: e.id, name: e.name, phase: p, review: e.review.status, selected: e.id === selectedId },
      }];
    }),
  };
}

/** Show the chosen imagery (or none). The layer sits under the first symbol layer so the style's place names stay on top,
 *  and the event layers (added afterwards) sit above everything. Where imagery has no coverage, the base style shows through. */
function applyBasemap(m: MLMap, basemap: Basemap) {
  const { imagery } = basemapOption(basemap);
  const applied = m.getStyle().layers.find((l) => l.id === 'imagery')?.metadata as { basemap?: Basemap } | undefined;
  if (applied && applied.basemap !== basemap) { m.removeLayer('imagery'); m.removeSource('imagery'); }
  if (imagery && applied?.basemap !== basemap) {
    m.addSource('imagery', { type: 'raster', tiles: [imagery.tiles], tileSize: 256, minzoom: imagery.minzoom, maxzoom: imagery.maxzoom, attribution: imagery.attribution });
    const firstSymbol = m.getStyle().layers.find((l) => l.type === 'symbol')?.id;
    m.addLayer({ id: 'imagery', type: 'raster', source: 'imagery', metadata: { basemap } }, firstSymbol);
  }
  // Event labels need a stronger halo on imagery.
  if (m.getLayer('events-label')) {
    const onImagery = !!imagery;
    m.setPaintProperty('events-label', 'text-color', onImagery ? '#ffffff' : token('--map-label'));
    m.setPaintProperty('events-label', 'text-halo-color', onImagery ? '#000000' : token('--map-halo'));
    m.setPaintProperty('events-label', 'text-halo-width', onImagery ? 2.5 : 1.5);
  }
}

export default function MapView({ theme, basemap, events, day, selectedId, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const [styleVersion, setStyleVersion] = useState(0); // bumps each time the layers are (re)added
  const ready = styleVersion > 0;
  const [zoom, setZoom] = useState(7);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const basemapRef = useRef(basemap);
  basemapRef.current = basemap;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const [mapTheme, setMapTheme] = useState<Theme | null>(null); // theme of the style currently loaded

  useEffect(() => {
    const m = new maplibregl.Map({ container: container.current!, style: styleFor(themeRef.current), center: NORMANDY, zoom: 7, attributionControl: { compact: true } });
    map.current = m;
    (window as unknown as { __map: MLMap }).__map = m; // e2e hook
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.addControl(new maplibregl.ScaleControl({}), 'bottom-left');
    m.on('zoomend', () => setZoom(m.getZoom()));
    // Handlers are registered once: layer-scoped listeners also fire for layers added later, after a style swap.
    for (const layer of ['events-point', 'events-area', 'events-line']) {
      m.on('click', layer, (ev: MapLayerMouseEvent) => onSelectRef.current(String(ev.features?.[0]?.properties?.id)));
      m.on('mouseenter', layer, () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', layer, () => (m.getCanvas().style.cursor = ''));
    }
    // Runs on first load and again after a theme switch replaces the style.
    m.on('style.load', () => {
      const active = token('--map-active'), past = token('--map-past'), stroke = token('--map-stroke'), selStroke = token('--map-selected-stroke');
      m.addSource('events', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({
        id: 'events-area', type: 'fill', source: 'events', filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': active, 'fill-opacity': ['case', ['==', ['get', 'phase'], 'active'], 0.25, 0.08] },
      });
      m.addLayer({
        id: 'events-line', type: 'line', source: 'events', filter: ['!=', ['geometry-type'], 'Point'],
        paint: { 'line-color': active, 'line-width': 2, 'line-opacity': ['case', ['==', ['get', 'phase'], 'active'], 0.9, 0.3] },
      });
      m.addLayer({
        id: 'events-point', type: 'circle', source: 'events', filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': ['case', ['get', 'selected'], 10, ['==', ['get', 'phase'], 'active'], 8, 5],
          'circle-color': ['case', ['==', ['get', 'phase'], 'active'], active, past],
          'circle-opacity': ['case', ['==', ['get', 'phase'], 'active'], 0.95, 0.55],
          'circle-stroke-width': ['case', ['get', 'selected'], 3, 2],
          'circle-stroke-color': ['case', ['get', 'selected'], selStroke, stroke],
        },
      });
      m.addLayer({
        id: 'events-label', type: 'symbol', source: 'events', filter: ['==', ['get', 'phase'], 'active'],
        layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-optional': true },
        paint: { 'text-color': token('--map-label'), 'text-halo-color': token('--map-halo'), 'text-halo-width': 1.5 },
      });
      applyBasemap(m, basemapRef.current);
      setMapTheme(themeRef.current);
      setStyleVersion((v) => v + 1);
      (window as unknown as { __mapReady: boolean }).__mapReady = true; // e2e hook
    });
    return () => { m.remove(); };
  }, []);

  // Swap the basemap when the effective theme changes. The style.load handler re-adds the event layers.
  useEffect(() => {
    if (!mapTheme || mapTheme === theme) return;
    (window as unknown as { __mapReady: boolean }).__mapReady = false;
    map.current!.setStyle(styleFor(theme));
  }, [theme, mapTheme]);

  // Toggling the basemap adds/removes one layer; no style swap, so view and selection are untouched.
  useEffect(() => {
    if (ready) applyBasemap(map.current!, basemap);
  }, [basemap, ready]);

  useEffect(() => {
    if (!ready) return;
    (map.current!.getSource('events') as GeoJSONSource).setData(toFeatures(events, day, zoom, selectedId));
  }, [styleVersion, events, day, zoom, selectedId]);

  // Fly to a newly selected event.
  useEffect(() => {
    const e = events.find((x) => x.id === selectedId);
    if (!e || !map.current) return;
    const first = (function find(c: unknown): [number, number] | null {
      if (Array.isArray(c) && typeof c[0] === 'number') return c as [number, number];
      return Array.isArray(c) ? find(c[0]) : null;
    })(e.geometry.coordinates);
    if (first) map.current.easeTo({ center: first, zoom: Math.max(map.current.getZoom(), e.zoom.min), duration: 600 });
  }, [selectedId, events]);

  return <div ref={container} className="map" data-testid="map" data-map-theme={mapTheme ?? undefined} data-basemap={basemap} aria-label="Map of events" />;
}
