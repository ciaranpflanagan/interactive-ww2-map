/** Unit test for src/time.ts date spans and labels. Run: npm run test:unit */
import assert from 'node:assert/strict';
import { fmtRange, phase, span, toDay } from '../src/time.ts';
import type { WW2Event } from '../src/types.ts';

const ev = (start: string, precision: string, end?: string) => ({ time: { start, end, precision, cite: [] } }) as unknown as WW2Event;

// month precision with an end (e.g. Colmar Pocket): whole months, no invented days
const colmar = ev('1944-11-01', 'month', '1945-02-01');
assert.equal(fmtRange(colmar), 'November 1944 – February 1945');
assert.deepEqual(span(colmar), [toDay('1944-11-01'), toDay('1945-02-28')]);
assert.equal(phase(colmar, toDay('1945-02-20')), 'active');
assert.equal(phase(colmar, toDay('1945-03-01')), 'past');
assert.equal(span(ev('1944-02-01', 'month', '1944-02-01'))[1], toDay('1944-02-29')); // leap year

// month precision without an end
const june = ev('1944-06-01', 'month');
assert.equal(fmtRange(june), 'June 1944');
assert.deepEqual(span(june), [toDay('1944-06-01'), toDay('1944-06-30')]);
assert.equal(fmtRange(ev('1944-06-01', 'month', '1944-06-01')), 'June 1944');

// year precision
assert.equal(fmtRange(ev('1944-01-01', 'year')), '1944');
assert.equal(fmtRange(ev('1944-01-01', 'year', '1945-01-01')), '1944 – 1945');
assert.deepEqual(span(ev('1944-01-01', 'year', '1945-01-01')), [toDay('1944-01-01'), toDay('1945-12-31')]);

// day / minute regression: exact days, end not extended
assert.equal(fmtRange(ev('1944-06-06', 'day')), '6 June 1944');
assert.equal(fmtRange(ev('1944-06-06T06:30:00Z', 'minute')), '6 June 1944');
assert.equal(fmtRange(ev('1944-06-06', 'day', '1944-06-12')), '6 June 1944 – 12 June 1944');
assert.deepEqual(span(ev('1944-06-06', 'day', '1944-06-12')), [toDay('1944-06-06'), toDay('1944-06-12')]);
console.log('time tests passed');
