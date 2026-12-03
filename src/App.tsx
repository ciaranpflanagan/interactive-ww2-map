import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Source, WW2Event } from './types';
import { DAY, span, toDay } from './time';
import { buildSearch, parseLink, type LinkState } from './deeplink';
import MapLoading from './components/MapLoading';
import Timeline from './components/Timeline';
import EventPanel from './components/EventPanel';
import AboutDialog from './components/AboutDialog';
import ThemeSwitch from './components/ThemeSwitch';
import { useTheme } from './theme';
import { useBasemap } from './basemap';
import BasemapToggle from './components/BasemapToggle';

import Legend from './components/Legend';
import Search from './components/Search';
import FilterPanel from './components/Filters';
import { hasSide, matches, type Filters } from './filters';

const DEFAULT_DATE = '1944-06-06';
const fmtIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

// MapLibre GL is the largest dependency; it loads in its own chunk when the map mounts.
const MapView = lazy(() => import('./components/MapView'));

export default function App() {
  const initial = useRef<LinkState>(parseLink(window.location.search)).current;
  const view = useRef<{ z: number; lat: number; lon: number } | null>(null);
  const [events, setEvents] = useState<WW2Event[] | null>(null);
  const [sources, setSources] = useState<Record<string, Source>>({});
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState(toDay(initial.date ?? DEFAULT_DATE));
  const [selectedId, setSelectedId] = useState<string | null>(initial.event ?? null);
  const [filters, setFilters] = useState<Filters>({ kind: initial.kind ?? [], side: initial.side ?? [], status: initial.status ?? [] });
  const [aboutOpen, setAboutOpen] = useState(false);
  const { pref, setPref, theme } = useTheme();
  const [basemap, setBasemap] = useBasemap(initial.basemap);

  useEffect(() => {
    Promise.all([fetch('data/events.json').then((r) => r.json()), fetch('data/sources.json').then((r) => r.json())])
      .then(([e, s]) => { setEvents(e); setSources(s); })
      .catch((e) => setError(String(e)));
  }, []);

  // Test/automation hook: lets e2e tests open an event without clicking a canvas pixel.
  useEffect(() => { (window as unknown as { __selectEvent: typeof setSelectedId }).__selectEvent = setSelectedId; }, []);

  const range = useMemo<[number, number]>(() => {
    if (!events?.length) return [toDay('1944-06-01'), toDay('1944-09-30')];
    const spans = events.map(span);
    return [Math.min(...spans.map((s) => s[0])) - DAY, Math.max(...spans.map((s) => s[1])) + DAY];
  }, [events]);

  const lastEvent = useRef<string | null>(initial.event ?? null);
  // A deep link may name an event or date the data doesn't have: fall back to defaults rather than showing nothing.
  useEffect(() => {
    if (!events) return;
    if (selectedId && !events.some((e) => e.id === selectedId)) { lastEvent.current = null; setSelectedId(null); } // replace, not push
    if (initial.date && (day < range[0] || day > range[1])) setDay(toDay(DEFAULT_DATE));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events]);

  // Selecting an event whose dates miss the current day moves the timeline to its start date (animated unless the
  // user prefers reduced motion). Events already selected by a deep link or on load never move the date.
  const tween = useRef<number>(0);
  const dayRef = useRef(day);
  dayRef.current = day;
  const stopTween = useCallback(() => { window.cancelAnimationFrame(tween.current); tween.current = 0; }, []);
  const changeDay = useCallback((d: number) => { stopTween(); setDay(d); }, [stopTween]);
  const handledEvent = useRef<string | null>(initial.event ?? null);
  useEffect(() => {
    if (!events || selectedId === handledEvent.current) return;
    handledEvent.current = selectedId;
    const ev = events.find((e) => e.id === selectedId);
    if (!ev) return;
    const [s, en] = span(ev);
    const from = dayRef.current;
    if (from >= s && from <= en) return;
    stopTween();
    const to = Math.min(Math.max(s, range[0]), range[1]);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setDay(to); return; }
    const t0 = performance.now();
    const dur = 500;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const eased = 1 - (1 - k) * (1 - k);
      setDay(from + Math.round(((to - from) / DAY) * eased) * DAY);
      tween.current = k < 1 ? window.requestAnimationFrame(step) : 0;
    };
    tween.current = window.requestAnimationFrame(step);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, selectedId]);
  useEffect(() => stopTween, [stopTween]);

  const currentSearch = useCallback(
    () => buildSearch({ event: selectedId ?? undefined, date: fmtIso(day), basemap, ...filters, ...(view.current ?? {}) }),
    [selectedId, day, basemap, filters],
  );
  const searchRef = useRef(currentSearch);
  searchRef.current = currentSearch;

  // Mirror state into the URL. A changed event pushes a history entry (so Back returns to the previous event);
  // everything else (date, basemap, view) replaces the current one.
  const writeUrl = useCallback((push: boolean) => {
    const url = `${window.location.pathname}${searchRef.current()}${window.location.hash}`;
    if (url === `${window.location.pathname}${window.location.search}${window.location.hash}`) return;
    try { window.history[push ? 'pushState' : 'replaceState'](null, '', url); } catch { /* sandboxed */ }
  }, []);
  const urlReady = events !== null;
  useEffect(() => {
    if (!urlReady) return;
    const changed = lastEvent.current !== selectedId;
    lastEvent.current = selectedId;
    writeUrl(changed);
  }, [urlReady, selectedId, day, basemap, filters, writeUrl]);

  // Debounced so panning doesn't flood the history API.
  const viewTimer = useRef<number>(0);
  const onViewChange = useCallback((v: { z: number; lat: number; lon: number }) => {
    view.current = v;
    window.clearTimeout(viewTimer.current);
    viewTimer.current = window.setTimeout(() => writeUrl(false), 300);
  }, [writeUrl]);
  useEffect(() => () => window.clearTimeout(viewTimer.current), []);

  // Back/Forward: restore the event named by the URL.
  useEffect(() => {
    const onPop = () => {
      const l = parseLink(window.location.search);
      lastEvent.current = l.event ?? null;
      setSelectedId(l.event ?? null);
      setFilters({ kind: l.kind ?? [], side: l.side ?? [], status: l.status ?? [] });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const copyLink = useCallback(async () => {
    const url = `${window.location.origin}${window.location.pathname}${searchRef.current()}`;
    try { await navigator.clipboard.writeText(url); return true; } catch { /* fall through */ }
    const ta = document.createElement('textarea');
    ta.value = url; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
    return ok;
  }, []);

  const selected = events?.find((e) => e.id === selectedId) ?? null;
  const filtered = useMemo(() => (events ?? []).filter((e) => matches(e, filters)), [events, filters]);
  // The selected event stays on the map even if a filter would hide it, so the open panel never points at nothing.
  const mapEvents = useMemo(() => (selected && !filtered.includes(selected) ? [...filtered, selected] : filtered), [filtered, selected]);
  const kinds = useMemo(() => [...new Set([...(events ?? []).map((e) => e.kind), ...filters.kind])].sort(), [events, filters.kind]);
  const noSide = useMemo(() => (events ?? []).filter((e) => !hasSide(e)).length, [events]);
  const byId = useMemo(() => new Map(events?.map((e) => [e.id, e]) ?? []), [events]);

  return (
    <div className="app">
      <header className="topbar">
        <h1>Interactive WW2 Map <span className="scope">Normandy, 1944</span></h1>
        <div className="finder">
          <Search events={filtered} onSelect={setSelectedId} />
          <FilterPanel filters={filters} onChange={setFilters} kinds={kinds} shown={filtered.length} total={events?.length ?? 0} noSide={noSide} />
        </div>
        <div className="topbar-actions">
          <button className="link" onClick={() => setAboutOpen(true)}>Sources &amp; method</button>
          <ThemeSwitch pref={pref} onChange={setPref} />
        </div>
      </header>
      {error && <div className="error" role="alert">Could not load data: {error}</div>}
      <main className="stage">
        <Suspense fallback={<MapLoading />}>
          <MapView initialView={initial} onViewChange={onViewChange} theme={theme} basemap={basemap} events={mapEvents} day={day} selectedId={selectedId} onSelect={setSelectedId} />
        </Suspense>
        <BasemapToggle basemap={basemap} onChange={setBasemap} />
        <Legend shifted={!!selected} />
        {selected && (
          <EventPanel event={selected} sources={sources} byId={byId} onSelect={setSelectedId} onClose={() => { setSelectedId(null); document.querySelector<HTMLElement>('.search-input')?.focus(); }} onOpenMethod={() => setAboutOpen(true)} onCopyLink={copyLink} />
        )}
      </main>
      <Timeline events={mapEvents} range={range} day={day} onChange={changeDay} />
      {aboutOpen && <AboutDialog sources={sources} events={events ?? []} onClose={() => setAboutOpen(false)} />}
    </div>
  );
}
