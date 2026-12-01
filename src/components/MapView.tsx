import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { ExpressionSpecification, GeoJSONSource, Map as MLMap, MapLayerMouseEvent } from 'maplibre-gl';
// MapLibre v6 loads its worker as a separate ES module. Vite must emit it as an asset.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

maplibregl.setWorkerUrl(workerUrl);
import type { WW2Event } from '../types';
import type { LinkState } from '../deeplink';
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

interface Props { initialView?: LinkState; onViewChange?: (v: { z: number; lat: number; lon: number }) => void; theme: Theme; basemap: Basemap; events: WW2Event[]; day: number; selectedId: string | null; onSelect: (id: string | null) => void }

/** Bearing (degrees clockwise from north) of the last segment of a line, with longitude scaled by latitude so it reads right on the map. */
function endBearing(coords: [number, number][]): number {
  const [a, b] = coords.slice(-2);
  const dx = (b[0] - a[0]) * Math.cos((b[1] * Math.PI) / 180), dy = b[1] - a[1];
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

/** One arrowhead point per LineString at its end, pointing along the last segment. Same visibility rules as the line itself. */
function toArrows(features: GeoJSON.Feature[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: features.flatMap((f) => {
      if (f.geometry.type !== 'LineString' || f.geometry.coordinates.length < 2) return [];
      const c = f.geometry.coordinates as [number, number][];
      return [{ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: c[c.length - 1] }, properties: { ...f.properties, bearing: endBearing(c) } }];
    }),
  };
}

/** Up-pointing arrowhead (the layer rotates it), drawn in the active colour with an outline so it reads on any basemap. */
function arrowImage(fill: string, outline: string): ImageData {
  const n = 32, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.beginPath(); g.moveTo(16, 3); g.lineTo(28, 28); g.lineTo(16, 22); g.lineTo(4, 28); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = outline; g.stroke();
  g.fillStyle = fill; g.fill();
  return g.getImageData(0, 0, n, n);
}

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
        properties: { id: e.id, name: e.name, phase: p, review: e.review.status, accuracy: e.geometry.accuracy, selected: e.id === selectedId },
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

export default function MapView({ initialView, onViewChange, theme, basemap, events, day, selectedId, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const [styleVersion, setStyleVersion] = useState(0); // bumps each time the layers are (re)added
  const ready = styleVersion > 0;
  const [zoom, setZoom] = useState(7);
  const onViewRef = useRef(onViewChange);
  onViewRef.current = onViewChange;
  // A deep link that sets the view wins over the fly-to of the event it names (first selection only).
  const skipFly = useRef(!!initialView?.event && (initialView.lat !== undefined || initialView.z !== undefined));
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const basemapRef = useRef(basemap);
  basemapRef.current = basemap;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const [mapTheme, setMapTheme] = useState<Theme | null>(null); // theme of the style currently loaded

  useEffect(() => {
    const m = new maplibregl.Map({ container: container.current!, style: styleFor(themeRef.current), center: initialView?.lat !== undefined && initialView.lon !== undefined ? [initialView.lon, initialView.lat] : NORMANDY, zoom: initialView?.z ?? 7, attributionControl: { compact: true } });
    map.current = m;
    (window as unknown as { __map: MLMap }).__map = m; // e2e hook
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.addControl(new maplibregl.ScaleControl({}), 'bottom-left');
    m.on('zoomend', () => setZoom(m.getZoom()));
    const reportView = () => { const c = m.getCenter(); onViewRef.current?.({ z: m.getZoom(), lat: c.lat, lon: c.lng }); };
    m.on('moveend', reportView);
    // Handlers are registered once: layer-scoped listeners also fire for layers added later, after a style swap.
    for (const layer of ['events-point', 'events-area', 'events-line', 'events-line-approx', 'events-arrow']) {
      m.on('click', layer, (ev: MapLayerMouseEvent) => onSelectRef.current(String(ev.features?.[0]?.properties?.id)));
      m.on('mouseenter', layer, () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', layer, () => (m.getCanvas().style.cursor = ''));
    }
    // Runs on first load and again after a theme switch replaces the style.
    m.on('style.load', () => {
      const active = token('--map-active'), past = token('--map-past'), stroke = token('--map-stroke'), selStroke = token('--map-selected-stroke');
      m.addSource('events', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addSource('events-arrows', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      // A style swap may keep images that were added at runtime; replace it so the arrow takes the new theme's colours.
      if (m.hasImage('arrow')) m.removeImage('arrow');
      m.addImage('arrow', arrowImage(active, stroke));
      const approx: ExpressionSpecification = ['==', ['get', 'accuracy'], 'approximate'];
      const isArea: ExpressionSpecification = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false];
      const isShape: ExpressionSpecification = ['!=', ['geometry-type'], 'Point'];
      const active_ = ['==', ['get', 'phase'], 'active'] as ExpressionSpecification;
      // Areas: lighter fill when approximate; the selected event is stronger.
      m.addLayer({
        id: 'events-area', type: 'fill', source: 'events', filter: isArea,
        paint: {
          'fill-color': active,
          'fill-opacity': ['case', ['get', 'selected'], ['case', approx, 0.22, 0.38], active_, ['case', approx, 0.12, 0.25], ['case', approx, 0.04, 0.08]],
        },
      });
      // MapLibre cannot data-drive line-dasharray, so outlines and axes are two layers split by accuracy.
      const lineWidth: ExpressionSpecification = ['case', ['get', 'selected'], 4, 2];
      const lineOpacity: ExpressionSpecification = ['case', ['get', 'selected'], 1, active_, 0.9, 0.3];
      m.addLayer({
        id: 'events-line', type: 'line', source: 'events', filter: ['all', isShape, ['!', approx]],
        layout: { 'line-join': 'round' },
        paint: { 'line-color': active, 'line-width': lineWidth, 'line-opacity': lineOpacity },
      });
      m.addLayer({
        id: 'events-line-approx', type: 'line', source: 'events', filter: ['all', isShape, approx],
        layout: { 'line-join': 'round' },
        paint: { 'line-color': active, 'line-width': lineWidth, 'line-opacity': lineOpacity, 'line-dasharray': [2, 2] },
      });
      m.addLayer({
        id: 'events-arrow', type: 'symbol', source: 'events-arrows',
        layout: { 'icon-image': 'arrow', 'icon-size': ['case', ['get', 'selected'], 0.75, 0.55], 'icon-rotate': ['get', 'bearing'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
        paint: { 'icon-opacity': ['case', ['get', 'selected'], 1, active_, 0.95, 0.4] },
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
    const fc = toFeatures(events, day, zoom, selectedId);
    (map.current!.getSource('events') as GeoJSONSource).setData(fc);
    (map.current!.getSource('events-arrows') as GeoJSONSource).setData(toArrows(fc.features));
  }, [styleVersion, events, day, zoom, selectedId]);

  // Fly to a newly selected event.
  useEffect(() => {
    const e = events.find((x) => x.id === selectedId);
    if (!e || !map.current) return;
    if (skipFly.current) { skipFly.current = false; return; }
    const first = (function find(c: unknown): [number, number] | null {
      if (Array.isArray(c) && typeof c[0] === 'number') return c as [number, number];
      return Array.isArray(c) ? find(c[0]) : null;
    })(e.geometry.coordinates);
    if (first) map.current.easeTo({ center: first, zoom: Math.max(map.current.getZoom(), e.zoom.min), duration: 600 });
  }, [selectedId, events]);

  return <div ref={container} className="map" data-testid="map" data-map-theme={mapTheme ?? undefined} data-basemap={basemap} aria-label="Map of events" />;
}
