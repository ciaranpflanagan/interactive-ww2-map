/** Unit test for src/track.ts (progressive drawing) and scripts/track.ts (validation). Run: npm run test:unit */
import assert from 'node:assert/strict';
import { atMs, endOfDay, trackProgress, unwrapLine, unwrapGeometry } from '../src/track.ts';
import { trackErrors } from './track.ts';
import { toDay } from '../src/time.ts';

const pts = [
  { at: '1941-05-24', coordinates: [0, 60] as [number, number] },
  { at: '1941-05-26', coordinates: [10, 60] as [number, number] },
  { at: '1941-05-28T12:00', coordinates: [10, 50] as [number, number] },
];

assert.equal(atMs('1941-05-24T06:30'), Date.UTC(1941, 4, 24, 6, 30));
assert.equal(atMs('1941-05-24T06:30:00Z'.replace(':00Z', 'Z')), Date.UTC(1941, 4, 24, 6, 30));
assert.equal(atMs('1941-05-24T06:30+01:00'), Date.UTC(1941, 4, 24, 5, 30));

// before the first point: nothing drawn, no marker
const before = trackProgress(pts, toDay('1941-05-23'));
assert.equal(before.state, 'before'); assert.deepEqual(before.drawn, []); assert.equal(before.position, null);

// day precision: end of the first day has reached the first vertex only
const d1 = trackProgress(pts, endOfDay(toDay('1941-05-24')));
assert.equal(d1.state, 'under way');
assert.ok(d1.position![0] > 0 && d1.position![0] < 5); // already moving: the first leg spans two days
assert.equal(d1.drawn.length, 2);

// hour precision: exactly halfway through the first leg
const half = trackProgress(pts, Date.UTC(1941, 4, 25));
assert.deepEqual(half.position, [5, 60]);
assert.deepEqual(half.drawn, [[0, 60], [5, 60]]);
assert.deepEqual(half.rest, [[5, 60], [10, 60], [10, 50]]);

// at a vertex, exactly
assert.deepEqual(trackProgress(pts, Date.UTC(1941, 4, 26)).position, [10, 60]);

// second leg, hour resolution: 12 h into a 60 h leg
const leg2 = trackProgress(pts, Date.UTC(1941, 4, 27));
assert.equal(leg2.drawn.length, 3);
assert.ok(Math.abs(leg2.position![1] - 60 + (10 * 24) / 60) < 1e-9);

// after the last point: fully drawn, marker at the end, nothing left
const done = trackProgress(pts, Date.UTC(1941, 5, 30));
assert.equal(done.state, 'finished'); assert.equal(done.drawn.length, 3); assert.deepEqual(done.position, [10, 50]); assert.deepEqual(done.rest, []);

// a leg over the antimeridian goes the short way, and the position stays in [-180, 180]
const am = trackProgress([{ at: '1943-01-01', coordinates: [170, 0] }, { at: '1943-01-03', coordinates: [-170, 0] }], Date.UTC(1943, 0, 2));

assert.ok(Math.abs(am.position![0]) === 180);

// validation
const ok = [{ at: '1941-05-24', coordinates: [0, 60] }, { at: '1941-05-25', coordinates: [1, 60] }];
assert.deepEqual(trackErrors({ points: ok }), []);
assert.equal(trackErrors({ points: [ok[1], ok[0]] }).length, 1);
assert.equal(trackErrors({ points: [ok[0], ok[0]] }).length, 1); // equal times are not ordered
assert.equal(trackErrors({ points: [ok[0], { at: '1941-05-25T08:00', coordinates: [1, 99] }] }).length, 1);
assert.equal(trackErrors({ points: [{ at: '1941-05-24T09:00', coordinates: [0, 0] }, { at: '1941-05-24T08:00', coordinates: [0, 0] }] }).length, 1);
console.log('✓ track tests passed');

// Drawing across the antimeridian: vertices are unwrapped so the line is short, and data is left untouched.
assert.deepEqual(unwrapLine([[170, 10], [-170, 12], [-160, 14]]), [[170, 10], [190, 12], [200, 14]]);
assert.deepEqual(unwrapLine([[-170, 10], [170, 12]]), [[-170, 10], [-190, 12]]);
assert.deepEqual(unwrapLine([[10, 0], [20, 0], [-20, 0]]), [[10, 0], [20, 0], [-20, 0]]); // no crossing: unchanged
const ring = [[175, 0], [-175, 0], [-175, 5], [175, 5], [175, 0]];
assert.deepEqual((unwrapGeometry({ type: 'Polygon', coordinates: [ring] }).coordinates as number[][][])[0].map((c) => c[0]), [175, 185, 185, 175, 175]);
assert.deepEqual(unwrapGeometry({ type: 'Point', coordinates: [-170, 1] }), { type: 'Point', coordinates: [-170, 1] });
