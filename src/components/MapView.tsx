import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { ExpressionSpecification, GeoJSONSource, Map as MLMap, MapLayerMouseEvent } from 'maplibre-gl';
// MapLibre v6 loads its worker as a separate ES module. Vite must emit it as an asset.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

maplibregl.setWorkerUrl(workerUrl);
import type { WW2Event } from '../types';
import type { LinkState } from '../deeplink';
import { phase } from '../time';
import { endOfDay, trackProgress, unwrapGeometry, unwrapLine } from '../track';
import { areaValidOn } from '../areas';
import type { Theme } from '../theme';
import { basemapOption, type Basemap, type Swipe } from '../basemap';
import SwipeDivider from './SwipeDivider';

// OpenFreeMap: free, no API key. Attribution is provided by the style itself.
// Positron (light) and dark are muted basemaps, so the event markers carry the colour; liberty competed with them.
const STYLE_LIGHT = import.meta.env.VITE_MAP_STYLE ?? 'https://tiles.openfreemap.org/styles/positron';
const STYLE_DARK = import.meta.env.VITE_MAP_STYLE ?? 'https://tiles.openfreemap.org/styles/dark';
const styleFor = (t: Theme) => (t === 'dark' ? STYLE_DARK : STYLE_LIGHT);
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

interface Props { initialView?: LinkState; home: { center: [number, number]; zoom: number; key: number; bounds?: [number, number, number, number] }; onViewChange?: (v: { z: number; lat: number; lon: number }) => void; theme: Theme; basemap: Basemap; swipe: Swipe | null; onSwipePos: (pos: number) => void; events: WW2Event[]; day: number; selectedId: string | null; onSelect: (id: string | null) => void }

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

const CLUSTER_MAX_ZOOM = 8; // above this, every point is drawn individually
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Splits the visible features: only past, unselected points can cluster. Active and selected events, areas and lines never do. */
function splitClusterable(fc: GeoJSON.FeatureCollection): { rest: GeoJSON.FeatureCollection; clusterable: GeoJSON.FeatureCollection } {
  const isClusterable = (f: GeoJSON.Feature) => f.geometry.type === 'Point' && f.properties?.phase === 'past' && !f.properties?.selected;
  return {
    clusterable: { type: 'FeatureCollection', features: fc.features.filter(isClusterable) },
    rest: { type: 'FeatureCollection', features: fc.features.filter((f) => !isClusterable(f)) },
  };
}

/** Future events are hidden; past events stay as faint context. The selected event is always shown. */
const shownOnMap = (e: WW2Event, p: ReturnType<typeof phase>, zoom: number, selectedId: string | null) =>
  e.id === selectedId || (p !== 'future' && zoom >= e.zoom.min - 0.5 && (e.zoom.max === undefined || zoom <= e.zoom.max));

function toFeatures(events: WW2Event[], day: number, zoom: number, selectedId: string | null): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: events.flatMap((e) => {
      const p = phase(e, day);
      // Points (dots and clusters) have no zoom limit: they show at every zoom. Only shapes and tracks follow their event's zoom range.
      const isDot = !e.track && e.geometry.type === 'Point';
      if (isDot ? p === 'future' && e.id !== selectedId : !shownOnMap(e, p, zoom, selectedId)) return [];
      const properties = { id: e.id, name: e.name, phase: p, review: e.review.status, accuracy: e.track?.accuracy ?? e.geometry.accuracy, selected: e.id === selectedId };
      // A timed track replaces the event's own geometry: only the part travelled by the timeline's time is drawn (and gets the arrowhead).
      if (e.track) {
        const drawn = trackProgress(e.track.points, endOfDay(day)).drawn;
        return drawn.length < 2 ? [] : [{ type: 'Feature' as const, id: e.id, geometry: { type: 'LineString' as const, coordinates: unwrapLine(drawn) }, properties }];
      }
      return [{ type: 'Feature' as const, id: e.id, geometry: unwrapGeometry(e.geometry as GeoJSON.Geometry), properties }];
    }),
  };
}

/** For timed tracks: the not-yet-travelled part of each route (faint) and a marker at the current position of tracks under way or finished. */
function toTrackExtras(events: WW2Event[], day: number, zoom: number, selectedId: string | null): { rest: GeoJSON.FeatureCollection; marker: GeoJSON.FeatureCollection } {
  const rest: GeoJSON.Feature[] = [], marker: GeoJSON.Feature[] = [];
  for (const e of events) {
    const p = phase(e, day);
    if (!e.track || !shownOnMap(e, p, zoom, selectedId)) continue;
    const t = trackProgress(e.track.points, endOfDay(day));
    const properties = { id: e.id, name: e.name, phase: p, review: e.review.status, accuracy: e.track.accuracy, selected: e.id === selectedId };
    if (t.rest.length >= 2) rest.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: unwrapLine(t.rest) }, properties });
    if (t.position && (properties.selected || p === 'active')) marker.push({ type: 'Feature', geometry: { type: 'Point', coordinates: t.position }, properties });
  }
  return { rest: { type: 'FeatureCollection', features: rest }, marker: { type: 'FeatureCollection', features: marker } };
}

/** Timed areas valid on `day`, one polygon feature each. Only the zoom gate applies: an area follows its own dates, not its event's. Keyed by event and index. */
function toTimedAreas(events: WW2Event[], day: number, zoom: number): Map<string, GeoJSON.Feature> {
  const out = new Map<string, GeoJSON.Feature>();
  for (const e of events) {
    if (!e.areas || zoom < e.zoom.min - 0.5 || (e.zoom.max !== undefined && zoom > e.zoom.max)) continue;
    e.areas.forEach((a, i) => {
      if (!areaValidOn(a, day)) return;
      out.set(`${e.id}#${i}`, { type: 'Feature', geometry: unwrapGeometry({ type: a.shape.type, coordinates: a.shape.coordinates } as GeoJSON.Geometry), properties: { id: e.id, name: a.label ?? e.name, accuracy: a.accuracy } });
    });
  }
  return out;
}

const AREA_FADE_MS = 250;

/** Sources, images and layers for the events. Called for the main map and, in the swipe, for the "then" map, which draws the same markers under the divider. */
function addEventLayers(m: MLMap) {
    const active = token('--map-active'), past = token('--map-past'), stroke = token('--map-stroke'), selStroke = token('--map-selected-stroke');
    m.addSource('events', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    m.addSource('events-clustered', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, cluster: true, clusterRadius: 45, clusterMaxZoom: CLUSTER_MAX_ZOOM });
    m.addSource('events-arrows', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    m.addSource('events-track-rest', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    m.addSource('events-track-marker', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    m.addSource('events-timed-areas', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    // A style swap may keep images that were added at runtime; replace it so the arrow takes the new theme's colours.
    if (m.hasImage('arrow')) m.removeImage('arrow');
    m.addImage('arrow', arrowImage(active, stroke));
    const approx: ExpressionSpecification = ['==', ['get', 'accuracy'], 'approximate'];
    const isArea: ExpressionSpecification = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false];
    const isShape: ExpressionSpecification = ['!=', ['geometry-type'], 'Point'];
    const active_ = ['==', ['get', 'phase'], 'active'] as ExpressionSpecification;
    // Timed areas sit beneath everything else the app draws. `fade` (0..1) is set per feature as an area appears or goes.
    const timed = token('--map-timed-area');
    m.addLayer({
      id: 'events-timed-area', type: 'fill', source: 'events-timed-areas',
      paint: { 'fill-color': timed, 'fill-opacity': ['*', ['get', 'fade'], ['case', approx, 0.2, 0.32]] },
    });
    m.addLayer({
      id: 'events-timed-area-line', type: 'line', source: 'events-timed-areas', filter: ['!', approx],
      layout: { 'line-join': 'round' }, paint: { 'line-color': timed, 'line-width': 2, 'line-opacity': ['*', ['get', 'fade'], 0.9] },
    });
    m.addLayer({
      id: 'events-timed-area-line-approx', type: 'line', source: 'events-timed-areas', filter: approx,
      layout: { 'line-join': 'round' }, paint: { 'line-color': timed, 'line-width': 2, 'line-opacity': ['*', ['get', 'fade'], 0.9], 'line-dasharray': [2, 2] },
    });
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
    // The part of a timed track the timeline has not reached yet: faint and dotted.
    m.addLayer({
      id: 'events-track-rest', type: 'line', source: 'events-track-rest',
      layout: { 'line-join': 'round' },
      paint: { 'line-color': active, 'line-width': 2, 'line-opacity': ['case', ['get', 'selected'], 0.5, 0.25], 'line-dasharray': [1, 2] },
    });
    m.addLayer({
      id: 'events-arrow', type: 'symbol', source: 'events-arrows',
      layout: { 'icon-image': 'arrow', 'icon-size': ['case', ['get', 'selected'], 0.75, 0.55], 'icon-rotate': ['get', 'bearing'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      paint: { 'icon-opacity': ['case', ['get', 'selected'], 1, active_, 0.95, 0.4] },
    });
    m.addLayer({
      id: 'events-track-marker', type: 'circle', source: 'events-track-marker',
      paint: { 'circle-radius': ['case', ['get', 'selected'], 7, 5], 'circle-color': active, 'circle-stroke-width': 2, 'circle-stroke-color': ['case', ['get', 'selected'], selStroke, stroke] },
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
    // Past points live in a clustering source: stacks collapse into a counted bubble at low zoom, singles draw as ordinary past markers.
    // They sit under events-point so a selected or active marker is never covered by a cluster.
    m.addLayer({
      id: 'events-past-point', type: 'circle', source: 'events-clustered', filter: ['!', ['has', 'point_count']],
      paint: { 'circle-radius': 5, 'circle-color': past, 'circle-opacity': 0.55, 'circle-stroke-width': 2, 'circle-stroke-color': stroke },
    }, 'events-point');
    m.addLayer({
      id: 'events-cluster', type: 'circle', source: 'events-clustered', filter: ['has', 'point_count'],
      paint: { 'circle-radius': ['step', ['get', 'point_count'], 13, 10, 17, 30, 21], 'circle-color': past, 'circle-opacity': 0.9, 'circle-stroke-width': 2, 'circle-stroke-color': stroke },
    }, 'events-point');
    m.addLayer({
      id: 'events-cluster-count', type: 'symbol', source: 'events-clustered', filter: ['has', 'point_count'],
      layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-allow-overlap': true },
      paint: { 'text-color': token('--map-cluster-text') },
    }, 'events-point');
    m.addLayer({
      id: 'events-label', type: 'symbol', source: 'events', filter: ['==', ['get', 'phase'], 'active'],
      layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-optional': true },
      paint: { 'text-color': token('--map-label'), 'text-halo-color': token('--map-halo'), 'text-halo-width': 1.5 },
    });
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

export default function MapView({ initialView, home, onViewChange, theme, basemap, swipe, onSwipePos, events, day, selectedId, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const [styleVersion, setStyleVersion] = useState(0); // bumps each time the layers are (re)added
  const ready = styleVersion > 0;
  const [zoom, setZoom] = useState(home.zoom);
  const homeRef = useRef(home);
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
  const thenContainer = useRef<HTMLDivElement>(null);
  const [thenMap, setThenMap] = useState<MLMap | null>(null); // the second, non-interactive map that draws the "then" side
  const [pos, setPos] = useState(swipe?.pos ?? 50);
  const swipeOn = !!swipe, thenId = swipe?.then;
  const [mapTheme, setMapTheme] = useState<Theme | null>(null); // theme of the style currently loaded

  useEffect(() => {
    const m = new maplibregl.Map({ container: container.current!, style: styleFor(themeRef.current), center: initialView?.lat !== undefined && initialView.lon !== undefined ? [initialView.lon, initialView.lat] : home.center, zoom: initialView?.z ?? home.zoom, attributionControl: { compact: true } });
    map.current = m;
    (window as unknown as { __map: MLMap }).__map = m; // e2e hook
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.addControl(new maplibregl.ScaleControl({}), 'bottom-left');
    m.on('zoomend', () => setZoom(m.getZoom()));
    const reportView = () => { const c = m.getCenter(); onViewRef.current?.({ z: m.getZoom(), lat: c.lat, lon: c.lng }); };
    m.on('moveend', reportView);
    // Handlers are registered once: layer-scoped listeners also fire for layers added later, after a style swap.
    for (const layer of ['events-point', 'events-past-point', 'events-timed-area', 'events-area', 'events-line', 'events-line-approx', 'events-arrow', 'events-track-marker']) {
      m.on('click', layer, (ev: MapLayerMouseEvent) => onSelectRef.current(String(ev.features?.[0]?.properties?.id)));
      m.on('mouseenter', layer, () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', layer, () => (m.getCanvas().style.cursor = ''));
    }
    // A cluster zooms in until it breaks apart.
    m.on('click', 'events-cluster', async (ev: MapLayerMouseEvent) => {
      const f = ev.features?.[0];
      if (!f || f.geometry.type !== 'Point') return;
      const src = m.getSource('events-clustered') as GeoJSONSource;
      const z = await src.getClusterExpansionZoom(Number(f.properties?.cluster_id));
      m.easeTo({ center: f.geometry.coordinates as [number, number], zoom: z, duration: reducedMotion() ? 0 : 500 });
    });
    m.on('mouseenter', 'events-cluster', () => (m.getCanvas().style.cursor = 'pointer'));
    m.on('mouseleave', 'events-cluster', () => (m.getCanvas().style.cursor = ''));
    // Runs on first load and again after a theme switch replaces the style.
    m.on('style.load', () => {
      addEventLayers(m);
      applyBasemap(m, basemapRef.current);
      setMapTheme(themeRef.current);
      setStyleVersion((v) => v + 1);
      (window as unknown as { __mapReady: boolean }).__mapReady = true; // e2e hook
    });
    return () => { m.remove(); };
  }, []);

  // "Then and now": a second map, clipped to the left of the divider and laid over the main one. It follows the main map's camera,
  // draws the "then" imagery and the same markers, and ignores input, so clicks and drags reach the main map underneath.
  useEffect(() => {
    if (!ready || !swipeOn || !container.current) return;
    const main = map.current!;
    const m = new maplibregl.Map({ container: thenContainer.current!, style: styleFor(theme), center: main.getCenter(), zoom: main.getZoom(), bearing: main.getBearing(), pitch: main.getPitch(), interactive: false, attributionControl: false, fadeDuration: 0 });
    const follow = () => m.jumpTo({ center: main.getCenter(), zoom: main.getZoom(), bearing: main.getBearing(), pitch: main.getPitch() });
    m.on('style.load', () => { addEventLayers(m); applyBasemap(m, thenIdRef.current!); setThenMap(m); (window as unknown as { __thenMap?: MLMap }).__thenMap = m; });
    main.on('move', follow);
    const ro = new ResizeObserver(() => { m.resize(); follow(); });
    ro.observe(container.current);
    return () => { main.off('move', follow); ro.disconnect(); setThenMap(null); (window as unknown as { __thenMap?: MLMap }).__thenMap = undefined; m.remove(); };
  }, [ready, swipeOn, theme]);
  const thenIdRef = useRef(thenId);
  thenIdRef.current = thenId;
  useEffect(() => { if (thenMap && thenId) applyBasemap(thenMap, thenId); }, [thenMap, thenId]);
  useEffect(() => { if (swipe) setPos(swipe.pos); }, [swipe?.pos]); // eslint-disable-line react-hooks/exhaustive-deps
  // The divider moves smoothly in local state; the URL hears about it once it settles.
  const posTimer = useRef<number>(0);
  const movePos = (p: number) => { setPos(p); window.clearTimeout(posTimer.current); posTimer.current = window.setTimeout(() => onSwipePos(p), 250); };
  useEffect(() => () => window.clearTimeout(posTimer.current), []);

  // Choosing a theatre flies to its default view. The first render (key 0) keeps the linked or default view.
  useEffect(() => {
    if (home.key === homeRef.current.key) return;
    homeRef.current = home;
    const duration = reducedMotion() ? 0 : 800;
    if (home.bounds) map.current?.fitBounds([[home.bounds[0], home.bounds[1]], [home.bounds[2], home.bounds[3]]], { padding: 60, maxZoom: 8, duration });
    else map.current?.easeTo({ center: home.center, zoom: home.zoom, duration });
  }, [home]);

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

  // Timed areas fade in and out as the timeline crosses their dates (instantly with reduced motion). `fades` holds every area still on screen.
  const fades = useRef(new Map<string, { feature: GeoJSON.Feature; o: number; goal: 0 | 1 }>());
  const fadeFrame = useRef(0);
  const fadeLast = useRef(0);
  const pushAreas = (maps: (MLMap | null)[]) => {
    const features = [...fades.current].map(([key, f]) => ({ ...f.feature, properties: { ...f.feature.properties, key, fade: f.o } }));
    for (const m of maps) (m?.getSource('events-timed-areas') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features });
  };
  useEffect(() => {
    if (!ready) return;
    const maps = [map.current!, thenMap];
    const wanted = toTimedAreas(events, day, zoom);
    for (const [key, f] of fades.current) if (!wanted.has(key)) f.goal = 0;
    for (const [key, feature] of wanted) {
      const f = fades.current.get(key);
      if (f) { f.feature = feature; f.goal = 1; } else fades.current.set(key, { feature, o: 0, goal: 1 });
    }
    window.cancelAnimationFrame(fadeFrame.current);
    if (reducedMotion()) {
      for (const [key, f] of fades.current) { if (f.goal === 0) fades.current.delete(key); else f.o = 1; }
      pushAreas(maps);
      return;
    }
    fadeLast.current = performance.now();
    const step = (now: number) => {
      const dt = (now - fadeLast.current) / AREA_FADE_MS;
      fadeLast.current = now;
      let moving = false;
      for (const [key, f] of fades.current) {
        f.o = f.goal ? Math.min(1, f.o + dt) : Math.max(0, f.o - dt);
        if (f.goal === 0 && f.o === 0) fades.current.delete(key); else if (f.o !== f.goal) moving = true;
      }
      pushAreas(maps);
      if (moving) fadeFrame.current = window.requestAnimationFrame(step);
    };
    step(fadeLast.current + 1);
  }, [styleVersion, thenMap, events, day, zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.cancelAnimationFrame(fadeFrame.current), []);

  useEffect(() => {
    if (!ready) return;
    const fc = toFeatures(events, day, zoom, selectedId);
    const { rest, clusterable } = splitClusterable(fc);
    const extras = toTrackExtras(events, day, zoom, selectedId);
    for (const m of [map.current!, thenMap]) {
      if (!m) continue;
      (m.getSource('events') as GeoJSONSource).setData(rest);
      (m.getSource('events-clustered') as GeoJSONSource).setData(clusterable);
      (m.getSource('events-arrows') as GeoJSONSource).setData(toArrows(rest.features));
      (m.getSource('events-track-rest') as GeoJSONSource).setData(extras.rest);
      (m.getSource('events-track-marker') as GeoJSONSource).setData(extras.marker);
    }
  }, [styleVersion, thenMap, events, day, zoom, selectedId]);

  // Fly to a newly selected event.
  useEffect(() => {
    const e = events.find((x) => x.id === selectedId);
    if (!e || !map.current) return;
    if (skipFly.current) { skipFly.current = false; return; }
    if (e.track) {
      // A timed track: show the whole route, in the part of the map the panel leaves uncovered.
      const b = new maplibregl.LngLatBounds();
      unwrapLine(e.track.points.map((p) => p.coordinates)).forEach((c) => b.extend(c));
      const panel = document.querySelector('[data-testid="event-panel"]'), box = container.current!.getBoundingClientRect();
      const padding = { top: 60, right: 60, bottom: 60, left: 60 };
      if (panel) {
        const r = panel.getBoundingClientRect();
        if (r.width >= box.width - 1) padding.bottom += Math.min(r.height, box.height * 0.6);
        else padding.left += r.right - box.left;
      }
      map.current.fitBounds(b, { padding, maxZoom: 9, duration: reducedMotion() ? 0 : 600 });
      return;
    }
    const first = (function find(c: unknown): [number, number] | null {
      if (Array.isArray(c) && typeof c[0] === 'number') return c as [number, number];
      return Array.isArray(c) ? find(c[0]) : null;
    })(e.geometry.coordinates);
    if (!first) return;
    // Shift the target into the part of the map the panel leaves uncovered: right of a side panel, above a bottom sheet.
    // `offset` applies to this move only, so the camera keeps no padding and deep-link views stay exact.
    const panel = document.querySelector('[data-testid="event-panel"]'), box = container.current!.getBoundingClientRect();
    let offset: [number, number] = [0, 0];
    if (panel) {
      const r = panel.getBoundingClientRect();
      if (r.width >= box.width - 1) {
        // Bottom sheet. Its content (hero image) can still be loading, so use its max-height bound rather than its height right now.
        const max = getComputedStyle(panel).maxHeight;
        const bound = max.endsWith('%') ? (parseFloat(max) / 100) * box.height : parseFloat(max);
        offset = [0, -Math.min(Number.isFinite(bound) ? Math.max(bound, r.height) : r.height, box.height) / 2];
      } else offset = [(r.right - box.left) / 2, 0];
    }
    map.current.easeTo({ center: first, zoom: Math.max(map.current.getZoom(), e.zoom.min), offset, duration: reducedMotion() ? 0 : 600 });
  }, [selectedId, events]);

  const thenLabel = thenId ? basemapOption(thenId) : null;
  return (
    <>
      <div ref={container} className="map" data-testid="map" data-map-theme={mapTheme ?? undefined} data-basemap={basemap} data-then={thenId} role="region" aria-label="Map of events. Events cannot be selected from the map by keyboard: use the search box or filters above." />
      {swipeOn && (
        <>
          <div ref={thenContainer} className="map map-then" data-testid="map-then" aria-hidden="true" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
          <SwipeDivider pos={pos} onChange={movePos} thenLabel={thenLabel!.label.replace('Aerial ', 'Aerial imagery ')} nowLabel={basemapOption(basemap).label} thenAttribution={thenLabel!.imagery!.attribution} />
        </>
      )}
    </>
  );
}
