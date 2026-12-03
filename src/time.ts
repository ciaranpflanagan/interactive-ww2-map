import type { WW2Event } from './types';

export const DAY = 86_400_000;
export const toDay = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export const fmtDay = (ms: number) =>
  new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Inclusive day range of an event. A month- or year-precision date covers its whole month or year, at the end as well as the start. */
export function span(e: WW2Event): [number, number] {
  const { precision } = e.time;
  const start = toDay(e.time.start);
  let end = e.time.end ? toDay(e.time.end) : start;
  if (precision === 'month' || precision === 'year') {
    const d = new Date(end);
    end = precision === 'month' ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0) : Date.UTC(d.getUTCFullYear(), 11, 31);
  }
  return [start, end];
}

export type Phase = 'active' | 'past' | 'future';
export function phase(e: WW2Event, day: number): Phase {
  const [s, en] = span(e);
  return day < s ? 'future' : day > en ? 'past' : 'active';
}

const fmtMonth = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fmtYear = (ms: number) => String(new Date(ms).getUTCFullYear());

/** Formats at the precision the source gives, so a month-precision date never shows an invented day. */
export function fmtRange(e: WW2Event) {
  const [s, en] = span(e);
  const f = e.time.precision === 'month' ? fmtMonth : e.time.precision === 'year' ? fmtYear : fmtDay;
  const [a, b] = [f(s), f(en)];
  return a === b ? a : `${a} – ${b}`;
}

/** The whole war: 1 Sep 1939 (Germany invades Poland) to 2 Sep 1945 (Japanese surrender signed). The timeline always spans this. */
export const WAR_START = toDay('1939-09-01');
export const WAR_END = toDay('1945-09-02');
export const inWar = (d: number) => d >= WAR_START && d <= WAR_END;

export type Level = 'campaign' | 'year' | 'month';
export const LEVELS: { id: Level; label: string }[] = [{ id: 'campaign', label: 'Campaigns' }, { id: 'year', label: 'Year' }, { id: 'month', label: 'Month' }];

/** The slice of the war the slider covers: the chosen campaign (or all of it), the calendar year or the calendar month containing `day`, clipped to the war. */
export function windowFor(level: Level, day: number, campaign?: [number, number]): [number, number] {
  if (level === 'campaign') return campaign ? [Math.max(campaign[0], WAR_START), Math.min(campaign[1], WAR_END)] : [WAR_START, WAR_END]; // no campaign chosen: the whole war
  const d = new Date(Math.min(WAR_END, Math.max(WAR_START, day))); // a not-yet-corrected out-of-war date still gets a valid window
  const y = d.getUTCFullYear(), m = d.getUTCMonth();
  const [lo, hi] = level === 'year' ? [Date.UTC(y, 0, 1), Date.UTC(y, 11, 31)] : [Date.UTC(y, m, 1), Date.UTC(y, m + 1, 0)];
  return [Math.max(lo, WAR_START), Math.min(hi, WAR_END)];
}
