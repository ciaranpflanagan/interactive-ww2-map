import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SeriesFile, Source, WW2Event } from './types';
import { fetchIndex, fetchSeries, fetchSources, fetchTheatre, type DataIndex } from './data';
import { DAY, inWar, span, toDay, WAR_END, WAR_START, type Level } from './time';
import { DEFAULT_THEATRE, inTheatre, isTheatreChoice, scopeLabel, theatreView, type TheatreChoice } from './theatres';
import DataLoading from './components/DataLoading';
import TheatrePicker from './components/TheatrePicker';
import { buildSearch, parseLink, type LinkState } from './deeplink';
import MapLoading from './components/MapLoading';
import { deriveCampaigns } from './campaigns';
import Timeline from './components/Timeline';
import SeriesChart from './components/SeriesChart';
import EventPanel from './components/EventPanel';
import AboutDialog from './components/AboutDialog';
import ChangelogDialog from './components/ChangelogDialog';
import ThemeSwitch from './components/ThemeSwitch';
import { useTheme } from './theme';
import { useBasemap, defaultBasemap, inFrance, DEFAULT_SWIPE_POS, type Basemap, type Swipe } from './basemap';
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
  const [index, setIndex] = useState<DataIndex | null>(null);
  // Events arrive one theatre file at a time (see src/data.ts): `loaded` maps a file's theatre id to its events.
  const [loaded, setLoaded] = useState<Record<string, WW2Event[]>>({});
  const [pending, setPending] = useState<string[]>([]);
  const requested = useRef(new Set<string>());
  const [sources, setSources] = useState<Record<string, Source>>({});
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState(toDay(initial.date ?? DEFAULT_DATE));
  const [selectedId, setSelectedId] = useState<string | null>(initial.event ?? null);
  const [theatre, setTheatre] = useState<TheatreChoice>(initial.theatre ?? DEFAULT_THEATRE);
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [level, setLevel] = useState<Level>('month'); // day-by-day scrubbing, as in a single campaign
  // Bumps when the user picks a theatre, so the map flies to that theatre's default view (not on first load).
  const [home, setHome] = useState(() => ({ ...theatreView(initial.theatre ?? DEFAULT_THEATRE), key: 0 }));
  const [filters, setFilters] = useState<Filters>({ kind: initial.kind ?? [], side: initial.side ?? [], status: initial.status ?? [] });
  const [aboutOpen, setAboutOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(initial.panel === 'changelog');
  const { pref, setPref, theme } = useTheme();
  const [chosenBasemap, setBasemap] = useBasemap(initial.basemap);
  // "Then and now": the swipe's "now" side is the modern map or satellite, never an aerial layer.
  const [swipe, setSwipe] = useState<Swipe | null>(() => (initial.then ? { then: initial.then, pos: initial.split ?? DEFAULT_SWIPE_POS } : null));
  const picked: Basemap = chosenBasemap ?? defaultBasemap(theatre);
  const basemap: Basemap = swipe && picked.startsWith('aerial-') ? 'map' : picked;
  const [centre, setCentre] = useState<[number, number]>(() => (initial.lon !== undefined && initial.lat !== undefined ? [initial.lon, initial.lat] : home.center));

  useEffect(() => {
    Promise.all([fetchIndex(), fetchSources()])
      .then(([i, s]) => { setIndex(i); setSources(s); })
      .catch((e) => setError(String(e)));
  }, []);

  // Monthly series for the chosen theatre (only the Atlantic has any so far); the chart renders once they arrive.
  const [seriesByTheatre, setSeriesByTheatre] = useState<Record<string, SeriesFile[]>>({});
  const seriesFile = theatre === 'all' ? undefined : index?.series?.[theatre];
  useEffect(() => {
    if (!seriesFile || theatre in seriesByTheatre) return;
    const t = theatre;
    fetchSeries(seriesFile).then((list) => setSeriesByTheatre((m) => ({ ...m, [t]: list }))).catch(() => { /* the chart is optional: the map works without it */ });
  }, [seriesFile, theatre, seriesByTheatre]);

  // Fetches the named theatre files once each. Ids with no file (a theatre that holds no events) are no-ops.
  const loadTheatres = useCallback((ids: string[]) => {
    if (!index) return;
    for (const t of index.theatres) {
      if (!ids.includes(t.id) || requested.current.has(t.id)) continue;
      requested.current.add(t.id);
      setPending((p) => [...p, t.id]);
      fetchTheatre(t.file)
        .then((list) => setLoaded((l) => ({ ...l, [t.id]: list })))
        .catch((e) => setError(String(e)))
        .finally(() => setPending((p) => p.filter((x) => x !== t.id)));
    }
  }, [index]);
  const loadAll = useCallback(() => loadTheatres(index?.theatres.map((t) => t.id) ?? []), [index, loadTheatres]);
  // The chosen theatre loads first; "All theatres" needs every file.
  useEffect(() => { if (index) loadTheatres(theatre === 'all' ? index.theatres.map((t) => t.id) : [theatre]); }, [index, theatre, loadTheatres]);

  const allLoaded = !!index && index.theatres.every((t) => t.id in loaded);
  // Null until the index and the theatre the page opened on are in, so the URL and deep-link checks wait for real data.
  const first = initial.theatre ?? DEFAULT_THEATRE;
  const ready = !!index && (first === 'all' ? allLoaded : first in loaded || !index.theatres.some((t) => t.id === first));
  const events = useMemo(() => (ready ? Object.values(loaded).flat() : null), [ready, loaded]);

  // Test/automation hook: lets e2e tests open an event without clicking a canvas pixel.
  useEffect(() => { (window as unknown as { __selectEvent: typeof setSelectedId }).__selectEvent = setSelectedId; }, []);

  const lastEvent = useRef<string | null>(initial.event ?? null);
  // A deep link may name an event or date the data doesn't have: fall back to defaults rather than showing nothing.
  const linkHandled = useRef(false);
  useEffect(() => {
    if (!events) return;
    if (initial.date && !inWar(day)) setDay(toDay(DEFAULT_DATE));
    // A linked event names its own theatre unless the link also chose one. It may sit in a theatre that is not loaded yet.
    const linked = initial.event ? events.find((e) => e.id === initial.event) : undefined;
    if (linked && !linkHandled.current) {
      linkHandled.current = true;
      if (!initial.theatre && linked.theatre && linked.theatre !== theatre && isTheatreChoice(linked.theatre)) { setTheatre(linked.theatre); setHome((h) => ({ ...theatreView(linked.theatre as TheatreChoice), key: h.key })); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events]);

  // An event named by the URL (deep link, Back/Forward) may live in a theatre that is not loaded: load the rest and
  // look there. Only once every file is in and it is still missing do we drop it (replace, not push).
  useEffect(() => {
    if (!events || !selectedId || events.some((e) => e.id === selectedId)) return;
    if (!allLoaded) { loadAll(); return; }
    lastEvent.current = null; setSelectedId(null);
  }, [events, selectedId, allLoaded, loadAll]);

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
    const ev = selectedId ? events.find((e) => e.id === selectedId) : undefined;
    // An event from a theatre that has not loaded yet stays unhandled, so the date still jumps once its data arrives.
    if (selectedId && !ev) return;
    handledEvent.current = selectedId;
    if (!ev) return;
    const [s, en] = span(ev);
    const from = dayRef.current;
    if (from >= s && from <= en) return;
    stopTween();
    const to = Math.min(Math.max(s, WAR_START), WAR_END);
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
    () => buildSearch({ event: selectedId ?? undefined, theatre, date: fmtIso(day), basemap, ...(swipe ? { then: swipe.then, split: swipe.pos } : {}), ...filters, ...(changelogOpen ? { panel: 'changelog' as const } : {}), ...(view.current ?? {}) }),
    [selectedId, theatre, day, basemap, swipe, filters, changelogOpen],
  );
  const searchRef = useRef(currentSearch);
  searchRef.current = currentSearch;

  // Mirror state into the URL. A changed event pushes a history entry (so Back returns to the previous event);
  // everything else (date, basemap, view) replaces the current one.
  const writeUrl = useCallback((pushIn: boolean) => {
    const url = `${window.location.pathname}${searchRef.current()}${window.location.hash}`;
    if (url === `${window.location.pathname}${window.location.search}${window.location.hash}`) return;
    // A debounced view write can run between the render that selected an event and its effect, and would replace
    // the entry instead of pushing. Whoever writes first pushes when the event in the URL is changing.
    const push = pushIn || new URLSearchParams(window.location.search).get('event') !== new URLSearchParams(searchRef.current()).get('event');
    try { window.history[push ? 'pushState' : 'replaceState'](null, '', url); } catch { /* sandboxed */ }
  }, []);
  const urlReady = events !== null;
  useEffect(() => {
    if (!urlReady) return;
    const changed = lastEvent.current !== selectedId;
    lastEvent.current = selectedId;
    writeUrl(changed);
  }, [urlReady, selectedId, theatre, day, basemap, swipe, filters, changelogOpen, writeUrl]);

  // Debounced so panning doesn't flood the history API.
  const viewTimer = useRef<number>(0);
  const onViewChange = useCallback((v: { z: number; lat: number; lon: number }) => {
    view.current = v;
    setCentre([v.lon, v.lat]);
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
      setTheatre(l.theatre ?? DEFAULT_THEATRE);
      setFilters({ kind: l.kind ?? [], side: l.side ?? [], status: l.status ?? [] });
      setChangelogOpen(l.panel === 'changelog');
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
  // Theatre first (it scopes the whole view), then the filters. Loading per theatre (#103) slots in here: `events` becomes the loaded set.
  const scoped = useMemo(() => (events ?? []).filter((e) => inTheatre(e, theatre)), [events, theatre]);
  // Search spans every theatre (filters still apply); the files it needs are fetched when the search box is used.
  const searchable = useMemo(() => (events ?? []).filter((e) => matches(e, filters)), [events, filters]);
  const searchSelect = useCallback((id: string) => {
    const ev = events?.find((e) => e.id === id);
    if (ev && !inTheatre(ev, theatre)) { // follow the result into its own theatre; the view stays where the user was looking
      const t: TheatreChoice = ev.theatre && isTheatreChoice(ev.theatre) ? ev.theatre : 'all';
      setTheatre(t);
    }
    setSelectedId(id);
  }, [events, theatre]);
  const filtered = useMemo(() => scoped.filter((e) => matches(e, filters)), [scoped, filters]);
  // The selected event stays on the map even if a filter would hide it, so the open panel never points at nothing.
  const mapEvents = useMemo(() => (selected && !filtered.includes(selected) ? [...filtered, selected] : filtered), [filtered, selected]);
  const kinds = useMemo(() => [...new Set([...scoped.map((e) => e.kind), ...filters.kind])].sort(), [scoped, filters.kind]);
  const noSide = useMemo(() => scoped.filter((e) => !hasSide(e)).length, [scoped]);
  const pickTheatre = useCallback((t: TheatreChoice) => {
    setTheatre(t);
    setHome((h) => ({ ...theatreView(t), key: h.key + 1 }));
    // The panel never points at an event the chosen theatre doesn't hold.
    const sel = events?.find((e) => e.id === selectedId);
    if (sel && !inTheatre(sel, t)) setSelectedId(null);
  }, [events, selectedId]);
  // Campaigns come from every loaded event, whatever the theatre; the tab loads the rest.
  const campaigns = useMemo(() => deriveCampaigns(events ?? []), [events]);
  const campaign = useMemo(() => campaigns.find((c) => c.id === campaignId) ?? null, [campaigns, campaignId]);
  const pickLevel = useCallback((l: Level) => { setLevel(l); if (l === 'campaign') loadAll(); }, [loadAll]);
  const pickCampaign = useCallback((id: string) => {
    const c = campaigns.find((x) => x.id === id);
    if (!c) return;
    setCampaignId(id);
    changeDay(Math.min(WAR_END, Math.max(WAR_START, c.start)));
    setHome((h) => ({ label: c.name, center: [(c.bounds[0] + c.bounds[2]) / 2, (c.bounds[1] + c.bounds[3]) / 2], zoom: 7, bounds: c.bounds, key: h.key + 1 }));
    // Any theatre filter that would hide the campaign gives way to "all", so the campaign's events are on the map.
    const ev = events?.find((e) => e.id === id);
    if (ev && !inTheatre(ev, theatre)) setTheatre(ev.theatre && isTheatreChoice(ev.theatre) ? ev.theatre : 'all');
  }, [campaigns, changeDay, events, theatre]);
  const byId = useMemo(() => new Map(events?.map((e) => [e.id, e]) ?? []), [events]);

  return (
    <div className="app">
      <header className="topbar">
        <h1>Interactive WW2 Map <span className="scope" data-testid="scope">{scopeLabel(theatre, events ?? [])}</span></h1>
        <div className="finder">
          <TheatrePicker theatre={theatre} onChange={pickTheatre} />
          <Search events={searchable} onSelect={searchSelect} onUse={loadAll} loading={!allLoaded} />
          <FilterPanel filters={filters} onChange={setFilters} kinds={kinds} shown={filtered.length} total={scoped.length} noSide={noSide} />
        </div>
        <div className="topbar-actions">
          <button className="link" onClick={() => setChangelogOpen(true)}>What&rsquo;s new</button>
          <button className="link" onClick={() => setAboutOpen(true)}>Sources &amp; method</button>
          <ThemeSwitch pref={pref} onChange={setPref} />
        </div>
      </header>
      {error && <div className="error" role="alert">Could not load data: {error}</div>}
      <main className="stage">
        <DataLoading theatres={pending} />
        <Suspense fallback={<MapLoading />}>
          <MapView initialView={initial} home={home} onViewChange={onViewChange} theme={theme} basemap={basemap} swipe={swipe} onSwipePos={(pos) => setSwipe((w) => (w ? { ...w, pos } : w))} events={mapEvents} day={day} selectedId={selectedId} onSelect={setSelectedId} />
        </Suspense>
        <BasemapToggle basemap={basemap} onChange={setBasemap} swipe={swipe} onSwipe={setSwipe} hasImagery={inFrance(centre[0], centre[1])} />
        <Legend shifted={!!selected} />
        {selected && (
          <EventPanel event={selected} sources={sources} byId={byId} onSelect={setSelectedId} onClose={() => { setSelectedId(null); document.querySelector<HTMLElement>('.search-input')?.focus(); }} onOpenMethod={() => setAboutOpen(true)} onCopyLink={copyLink} />
        )}
      </main>
      {seriesByTheatre[theatre] && <SeriesChart files={seriesByTheatre[theatre]} day={day} sources={sources} onPick={changeDay} />}
      <Timeline events={mapEvents} day={day} onChange={changeDay} level={level} onLevel={pickLevel} campaigns={campaigns} campaign={campaign} onCampaign={pickCampaign} />
      {changelogOpen && <ChangelogDialog onClose={() => { setChangelogOpen(false); document.querySelector<HTMLElement>('.topbar-actions .link')?.focus(); }} />}
      {aboutOpen && <AboutDialog sources={sources} counts={index?.review ?? {}} onClose={() => setAboutOpen(false)} />}
    </div>
  );
}
