// The validator rejects series that break the sourcing rules. Fixture only; the real data is checked by data:validate.
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { ROOT } from './lib.ts';

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);
const v = ajv.compile(JSON.parse(readFileSync(join(ROOT, 'schema/series.schema.json'), 'utf8')));
const point = { month: '1942-03', value: 5, cite: [{ source: 's', quote: '5' }] };
const doc = (p: object) => ({ id: 'x', theatre: 'atlantic', title: 't', review: { status: 'unreviewed' }, series: [{ id: 'a', label: 'A', unit: 'tons', points: [p] }] });

assert.ok(v(doc(point)), 'a cited month is valid');
assert.ok(v(doc({ ...point, low: 4, high: 6, disputed: true })), 'ranges and disputed are valid');
assert.ok(!v(doc({ ...point, cite: [{ source: 's' }] })), 'a cite needs a quote');
assert.ok(!v(doc({ month: '1942-03', value: 5 })), 'a point needs a cite');
assert.ok(!v(doc({ ...point, month: '1946-01' })), 'months outside the war are rejected');
assert.ok(!v(doc({ ...point, month: '1939-08' })), 'August 1939 is before the war');
console.log('✓ series schema tests passed');
