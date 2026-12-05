/** Unit test for src/areas.ts (validity filtering) and scripts/areas.ts (validation). Run: npm run test:unit */
import assert from 'node:assert/strict';
import { areaValidOn } from '../src/areas.ts';
import { areaErrors } from './areas.ts';
import { toDay } from '../src/time.ts';

const on = (from: string, to: string, day: string) => areaValidOn({ valid: { from, to } }, toDay(day));
// Bare dates are inclusive at both ends.
assert.equal(on('1943-03-01', '1943-05-31', '1943-02-28'), false);
assert.equal(on('1943-03-01', '1943-05-31', '1943-03-01'), true);
assert.equal(on('1943-03-01', '1943-05-31', '1943-04-15'), true);
assert.equal(on('1943-03-01', '1943-05-31', '1943-05-31'), true);
assert.equal(on('1943-03-01', '1943-05-31', '1943-06-01'), false);
assert.equal(on('1943-03-01', '1943-03-01', '1943-03-01'), true); // a single day
// Datetimes: the timeline day counts if any moment of it is inside.
assert.equal(on('1943-03-01T18:00', '1943-03-02T06:00', '1943-03-01'), true);
assert.equal(on('1943-03-01T18:00', '1943-03-02T06:00', '1943-03-02'), true);
assert.equal(on('1943-03-01T18:00', '1943-03-02T06:00', '1943-03-03'), false);
assert.equal(on('1943-03-01T18:00', '1943-03-02T06:00', '1943-02-28'), false);

const ring = [[0, 0], [1, 0], [1, 1], [0, 0]];
const ok = { shape: { type: 'Polygon', coordinates: [ring] }, valid: { from: '1943-03-01', to: '1943-03-02' } };
assert.deepEqual(areaErrors([ok]), []);
assert.equal(areaErrors([{ ...ok, valid: { from: '1943-03-03', to: '1943-03-02' } }]).length, 1); // out of order
assert.equal(areaErrors([{ ...ok, valid: { from: 'nonsense', to: '1943-03-02' } }]).length >= 1, true);
assert.equal(areaErrors([{ ...ok, shape: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1]]] } }]).length >= 1, true); // unclosed ring
assert.equal(areaErrors([{ ...ok, shape: { type: 'Polygon', coordinates: [[[0, 100], [1, 0], [1, 1], [0, 100]]] } }]).length >= 1, true); // bad latitude
console.log('✓ areas');
