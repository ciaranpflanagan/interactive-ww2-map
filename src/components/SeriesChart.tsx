import { useMemo, useState } from 'react';
import type { SeriesFile, Source } from '../types';
import { toDay } from '../time';

interface Props { files: SeriesFile[]; day: number; sources: Record<string, Source>; onPick: (day: number) => void }

// The chart always spans the war (September 1939 to September 1945); a month with no cited figure is simply empty.
const FIRST = 1939 * 12 + 8, LAST = 1945 * 12 + 8;
const N = LAST - FIRST + 1;
const idx = (month: string) => +month.slice(0, 4) * 12 + (+month.slice(5, 7) - 1) - FIRST;
const monthLabel = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fmtNum = (n: number) => n.toLocaleString('en-GB');
const ROW = 90; // one row fills the panel (the two old rows were 2 x 34 + gap, and the readout wraps to two lines)

/**
 * Monthly figures for the chosen theatre, one small row per series on a shared time axis, with the timeline's date marked.
 * Each month that has a cited figure is a keyboard stop (arrows move between them); hover or focus shows the values and their sources.
 * A visually hidden table carries the same numbers. Months without a cited figure are left empty, never interpolated.
 */
export default function SeriesChart({ files, day, sources, onPick }: Props) {
  const rows = useMemo(() => files.flatMap((f) => f.series.map((s) => ({ file: f, ...s, byMonth: new Map(s.points.map((p) => [p.month, p])), max: Math.max(1, ...s.points.map((p) => p.high ?? p.value)) }))), [files]);
  const months = useMemo(() => [...new Set(rows.flatMap((r) => r.points.map((p) => p.month)))].sort(), [rows]);
  const [active, setActive] = useState<string | null>(null);
  const [roving, setRoving] = useState<string | null>(null);
  const stop = roving && months.includes(roving) ? roving : months[0];
  const shown = active ?? null;
  const d = new Date(day);
  const nowFrac = Math.min(1, Math.max(0, (d.getUTCFullYear() * 12 + d.getUTCMonth() - FIRST + (d.getUTCDate() - 1) / 31) / N));

  const sourceName = (id: string) => { const x = sources[id]; return x ? `${x.author ? `${x.author}, ` : ''}${x.title.replace(/\s*\(.*$/, '')}` : id; };
  const describe = (m: string) => rows.filter((r) => r.byMonth.has(m)).map((r) => {
    const p = r.byMonth.get(m)!;
    return `${r.label}: ${fmtNum(p.value)} ${r.unit}${p.low !== undefined && p.high !== undefined ? ` (range ${fmtNum(p.low)}–${fmtNum(p.high)})` : ''}${p.disputed ? ', disputed' : ''}`;
  }).join('; ');

  const move = (e: React.KeyboardEvent, m: string) => {
    const i = months.indexOf(m);
    const next = e.key === 'ArrowRight' ? months[i + 1] : e.key === 'ArrowLeft' ? months[i - 1] : e.key === 'Home' ? months[0] : e.key === 'End' ? months[months.length - 1] : undefined;
    if (!next) return;
    e.preventDefault();
    setRoving(next); setActive(next);
    (e.currentTarget.parentElement?.querySelector(`[data-month="${next}"]`) as HTMLElement | null)?.focus();
  };

  return (
    <section className="series" aria-label={files.map((f) => f.title).join(', ')} data-testid="series-chart">
      <div className="series-rows">
        {rows.map((r) => (
          <div className="series-row" key={r.id}>
            <span className="series-label">{r.label} <span className="muted">({r.unit}, max {fmtNum(r.max)})</span></span>
            <svg viewBox={`0 0 ${N} ${ROW}`} preserveAspectRatio="none" aria-hidden focusable="false">
              {r.points.map((p) => (
                <rect key={p.month} className={`series-bar${p.disputed ? ' disputed' : ''}${shown === p.month ? ' on' : ''}`} x={idx(p.month) + 0.1} width={0.8}
                  y={ROW - (p.value / r.max) * (ROW - 2)} height={(p.value / r.max) * (ROW - 2)} />
              ))}
            </svg>
          </div>
        ))}
        <div className="series-hits" role="group" aria-label="Months with a cited figure. Use the left and right arrow keys to move between them.">
          {months.map((m) => (
            <button key={m} type="button" data-month={m} className="series-hit" style={{ left: `${(idx(m) / N) * 100}%`, width: `${100 / N}%` }}
              tabIndex={m === stop ? 0 : -1} aria-label={`${monthLabel(m)}. ${describe(m)}`}
              onMouseEnter={() => setActive(m)} onMouseLeave={() => setActive(null)}
              onFocus={() => { setActive(m); setRoving(m); }} onBlur={() => setActive(null)}
              onKeyDown={(e) => move(e, m)}
              onClick={() => onPick(toDay(`${m}-15`))} />
          ))}
        </div>
        <span className="series-now" style={{ left: `${nowFrac * 100}%` }} data-testid="series-now" aria-hidden />
      </div>
      <div className="series-axis" aria-hidden>
        {[1940, 1941, 1942, 1943, 1944, 1945].map((y) => <span key={y} style={{ left: `${((y * 12 - FIRST) / N) * 100}%` }}>{y}</span>)}
      </div>
      <p className="series-readout small" data-testid="series-readout">
        {shown ? <><strong>{monthLabel(shown)}</strong> · {describe(shown)} · <span className="muted">{[...new Set(rows.flatMap((r) => r.byMonth.get(shown)?.cite ?? []).map((c) => `${sourceName(c.source)}${c.locator && c.locator !== 'fixture' ? `, ${c.locator.replace(/,? ?(\d{4} table|[A-Z][a-z]+ row).*$/, '')}` : ''}`))].join('; ')}</span></>
          : <span className="muted">Hover or focus a month for its figures and source. Months with no cited figure are left empty.</span>}
      </p>
      <table className="sr-only">
        <caption>{files.map((f) => f.title).join(', ')}, by month</caption>
        <thead><tr><th scope="col">Month</th>{rows.map((r) => <th scope="col" key={r.id}>{r.label} ({r.unit})</th>)}<th scope="col">Source</th></tr></thead>
        <tbody>
          {months.map((m) => (
            <tr key={m}>
              <th scope="row">{monthLabel(m)}</th>
              {rows.map((r) => <td key={r.id}>{r.byMonth.has(m) ? fmtNum(r.byMonth.get(m)!.value) : 'no cited figure'}</td>)}
              <td>{[...new Set(rows.flatMap((r) => r.byMonth.get(m)?.cite ?? []).map((c) => `${sourceName(c.source)}, ${c.locator ?? ''}`))].join('; ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
