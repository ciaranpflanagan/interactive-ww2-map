import { useEffect, useMemo, useState } from 'react';
import type { WW2Event } from '../types';
import { DAY, fmtDay, LEVELS, span, WAR_END, WAR_START, windowFor, type Level } from '../time';

interface Props { events: WW2Event[]; day: number; onChange: (d: number) => void; level: Level; onLevel: (l: Level) => void }

const fmtWindow = (level: Level, day: number) => {
  if (level === 'war') return '1939–45';
  const d = new Date(day);
  return level === 'year' ? String(d.getUTCFullYear()) : d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
};

/**
 * The slider covers one window of the war (all of it, a calendar year or a calendar month) so day-by-day
 * scrubbing stays easy in a month while the whole 1939–45 range is one click away. The window follows the date.
 */
export default function Timeline({ events, day, onChange, level, onLevel }: Props) {
  const [playing, setPlaying] = useState(false);
  const [lo, hi] = useMemo(() => windowFor(level, day), [level, day]);
  const days = Math.round((hi - lo) / DAY);
  // The date always runs the whole war; the window only sets how much of it the slider shows.
  const [loLimit, hiLimit] = [WAR_START, WAR_END];

  // Histogram: how many events are active on each day of the window.
  const counts = useMemo(() => {
    const c = new Array(days + 1).fill(0);
    for (const e of events) {
      const [s, en] = span(e);
      for (let d = Math.max(s, lo); d <= Math.min(en, hi); d += DAY) c[Math.round((d - lo) / DAY)]++;
    }
    return c;
  }, [events, lo, hi, days]);
  const max = Math.max(1, ...counts);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => onChange(Math.min(hiLimit, day + DAY)), 400);
    if (day >= hiLimit) setPlaying(false);
    return () => clearInterval(t);
  }, [playing, day, onChange, hiLimit]);

  // Arrows, Page Up/Down (a week) and Home/End are handled explicitly so every browser behaves the same.
  // Arrows and weeks cross window edges (the window follows); Home/End go to the ends of the current window.
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const delta: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 7, PageDown: -7 };
    let next: number;
    if (e.key in delta) next = day + delta[e.key] * DAY;
    else if (e.key === 'Home') next = lo;
    else if (e.key === 'End') next = hi;
    else return;
    e.preventDefault();
    setPlaying(false);
    onChange(Math.min(hiLimit, Math.max(loLimit, next)));
  };

  return (
    <footer className="timeline">
      <button className="play" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'}>{playing ? '❚❚' : '▶'}</button>
      <div className="track">
        <div className="histogram" aria-hidden>
          {counts.map((n, i) => <span key={i} style={{ height: `${(n / max) * 100}%` }} />)}
        </div>
        <input
          type="range" min={0} max={days} step={1} value={Math.round((day - lo) / DAY)}
          onKeyDown={onKeyDown}
          onChange={(e) => onChange(lo + Number(e.target.value) * DAY)}
          aria-label="Date" aria-valuetext={fmtDay(day)}
        />
      </div>
      <div className="timeline-side">
        <div className="levels" role="group" aria-label="Timeline zoom">
          {LEVELS.map((l) => (
            <button key={l.id} aria-pressed={level === l.id} onClick={() => onLevel(l.id)}>{l.label}</button>
          ))}
        </div>
        <span className="window" data-testid="timeline-window">{fmtWindow(level, day)}</span>
      </div>
      <output className="date" data-testid="current-date">{fmtDay(day)}</output>
    </footer>
  );
}
