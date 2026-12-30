// Unit-style tests for the Wikidata importer's pure logic (theatre assignment, dedupe, parents). Fixtures only, no network.
import { test, expect } from './helpers/base';
import { assignTheatre, collapse, plan, pointErrors, slug, theatreByRegion, type PartGraph, type Row } from '../scripts/wikidata-lib.ts';

const v = (value: string) => ({ value });
const E = 'http://www.wikidata.org/entity/';
function row(q: string, label: string, o: { coord?: string; start?: string; prec?: string; end?: string; type?: string } = {}): Row {
  return {
    e: v(E + q), eLabel: v(label),
    ...(o.coord !== '' ? { coord: v(o.coord ?? 'Point(10 50)') } : {}),
    ...(o.start !== '' ? { start: v(o.start ?? '+1942-05-01T00:00:00Z'), startPrec: v(o.prec ?? '11') } : {}),
    ...(o.end ? { end: v(o.end), endPrec: v('11') } : {}),
    ...(o.type ? { type: v(E + o.type) } : {}),
  };
}
const graph = (edges: [string, string][]): PartGraph => {
  const g: PartGraph = new Map();
  for (const [a, b] of edges) { if (!g.has(a)) g.set(a, new Set()); g.get(a)!.add(b); }
  return g;
};
const none = { qids: new Map<string, string>(), ids: new Set<string>() };

test.describe('slug', () => {
  test('transliterates letters that do not decompose instead of dropping them', () => {
    expect(slug('Battle of Mława')).toBe('battle-of-mlawa');
    expect(slug('ł Ł ø Ø đ Đ ß ẞ æ Æ œ Œ ı ð Ð ħ Ħ þ Þ')).toBe('l-l-o-o-d-d-ss-ss-ae-ae-oe-oe-i-d-d-h-h-th-th');
  });
  test('still strips accents, including from a transliterated letter', () => {
    expect(slug('Łódź')).toBe('lodz');
    expect(slug('Ǿ İzmir')).toBe('o-izmir');
  });
});

test.describe('theatre assignment', () => {
  test('nearest theatre root up the part-of chain wins', () => {
    // battle -> campaign -> North African campaign (Q218678) -> Western Front (Q216184, unrealistically)
    const g = graph([['Q1', 'Q2'], ['Q2', 'Q218678'], ['Q218678', 'Q216184']]);
    expect(assignTheatre('Q1', g, [0, 0])).toEqual({ theatre: 'mediterranean-north-africa', via: 'Q218678' });
  });
  test('chain beats region, even when the coordinates say otherwise', () => {
    const g = graph([['Q1', 'Q189266']]);
    expect(assignTheatre('Q1', g, [-1, 49])).toEqual({ theatre: 'eastern-front', via: 'Q189266' }); // Normandy coords, Eastern Front chain
  });
  test('equal-depth roots resolve by the table order, deterministically', () => {
    const g = graph([['Q1', 'Q189266'], ['Q1', 'Q216184']]);
    expect(assignTheatre('Q1', g, [0, 0]).via).toBe('Q216184');
  });
  test('a part-of cycle terminates and falls back to region', () => {
    const g = graph([['Q1', 'Q2'], ['Q2', 'Q1']]);
    expect(assignTheatre('Q1', g, [-1, 49])).toEqual({ theatre: 'western-europe' });
  });
  test('region fallback boxes', () => {
    expect(theatreByRegion(-1, 49)).toBe('western-europe'); // Normandy
    expect(theatreByRegion(44.5, 48.7)).toBe('eastern-front'); // Stalingrad
    expect(theatreByRegion(28.9, 30.8)).toBe('mediterranean-north-africa'); // El Alamein
    expect(theatreByRegion(-157.9, 21.4)).toBe('pacific'); // Pearl Harbor
    expect(theatreByRegion(139.7, 35.7)).toBe('pacific'); // Tokyo
    expect(theatreByRegion(40, 75)).toBe('other'); // Arctic convoy route
  });
});

test.describe('plan: eligibility and dedupe', () => {
  test('skips records with no label, coordinates, usable date or WW2 window', () => {
    const ents = collapse([
      row('Q10', 'Q10'), // label is just the QID: no English label
      row('Q11', 'No coord', { coord: '' }),
      row('Q12', 'Year only', { prec: '9' }),
      row('Q13', 'Too early', { start: '+1914-07-28T00:00:00Z' }),
      row('Q14', 'Too late', { start: '+1946-01-01T00:00:00Z' }),
      row('Q15', 'Fine'),
    ]);
    const { planned, skipped } = plan(ents, new Map(), none);
    expect(planned.map((p) => p.record.id)).toEqual(['fine']);
    expect(skipped).toEqual({ 'no English label': 1, 'no coordinates': 1, 'no day/month-precision date': 1, 'outside 1939-09-01..1945-09-02': 2 });
  });
  test('a QID already imported under another id is skipped', () => {
    const existing = { qids: new Map([['Q20', 'some-curated-id']]), ids: new Set(['some-curated-id']) };
    const { planned, skipped } = plan(collapse([row('Q20', 'Battle of Somewhere'), row('Q21', 'Battle of Elsewhere')]), new Map(), existing);
    expect(planned.map((p) => p.record.wikidata)).toEqual(['Q21']);
    expect(skipped['already imported (wikidata QID present)']).toBe(1);
  });
  test('a different entity with an existing slug never takes that file name', () => {
    const existing = { qids: new Map([['Q1', 'battle-of-x']]), ids: new Set(['battle-of-x']) };
    const { planned } = plan(collapse([row('Q30', 'Battle of X')]), new Map(), existing);
    expect(planned.map((p) => p.record.id)).toEqual(['battle-of-x-q30']);
  });
  test('two new entities with one label get distinct ids, stably by QID order', () => {
    const { planned } = plan(collapse([row('Q41', 'Raid'), row('Q40', 'Raid')]), new Map(), none);
    expect(planned.map((p) => p.record.id)).toEqual(['raid', 'raid-q41']);
    expect(planned[0].record.wikidata).toBe('Q40');
  });
  test('duplicate rows for one entity (several types) collapse to one record', () => {
    const { planned } = plan(collapse([row('Q50', 'Battle of Y', { type: 'Q178561' }), row('Q50', 'Battle of Y', { type: 'Q645883' })]), new Map(), none);
    expect(planned).toHaveLength(1);
    expect(planned[0].record.kind).toBe('battle');
  });
});

test.describe('plan: records', () => {
  test('parent: nearest ancestor that is a record, new or curated; none when none exists', () => {
    const existing = { qids: new Map([['Q8641370', 'operation-overlord']]), ids: new Set(['operation-overlord']) };
    const g = graph([['Q60', 'Q61'], ['Q61', 'Q62'], ['Q62', 'Q8641370'], ['Q63', 'Q99']]);
    const ents = collapse([row('Q60', 'Child'), row('Q62', 'Grandparent'), row('Q63', 'Orphan')]);
    const byQ = Object.fromEntries(plan(ents, g, existing).planned.map((p) => [p.record.wikidata, p.record]));
    expect(byQ.Q60.parent).toBe('grandparent'); // Q61 has no record: skip to Q62
    expect(byQ.Q62.parent).toBe('operation-overlord'); // curated record's id
    expect(byQ.Q63.parent).toBeUndefined();
  });
  test('part-of cycles do not produce a parent cycle', () => {
    const g = graph([['Q70', 'Q71'], ['Q71', 'Q70']]);
    const { planned } = plan(collapse([row('Q70', 'Alpha'), row('Q71', 'Beta')]), g, none);
    const parents = Object.fromEntries(planned.map((p) => [p.record.id, p.record.parent]));
    expect(Object.values(parents).filter(Boolean)).toHaveLength(1);
  });
  test('records are unreviewed, cite exact statements, carry the theatre and a valid point', () => {
    const g = graph([['Q80', 'Q189266']]);
    const { planned } = plan(collapse([row('Q80', 'Battle of Z', { coord: 'Point(44.5 48.7)', end: '+1942-06-01T00:00:00Z' })]), g, none);
    const r = planned[0].record;
    expect(r.review.status).toBe('unreviewed');
    expect(r.time.cite[0]).toEqual({ source: 'wikidata', locator: 'Q80 P580 / P582' });
    expect(r.geometry.cite[0].locator).toBe('Q80 P625');
    expect(r.geometry.accuracy).toBe('representative');
    expect(pointErrors(r.geometry.coordinates)).toEqual([]);
    expect(r.theatre).toBe('eastern-front');
    expect(r.review.notes).not.toContain('Theatre');
    expect(planned[0]).toMatchObject({ theatre: 'eastern-front', fellBack: false });
  });
  test('region fallback is recorded as such', () => {
    const { planned } = plan(collapse([row('Q90', 'Somewhere', { coord: 'Point(-1 49)' })]), new Map(), none);
    expect(planned[0]).toMatchObject({ theatre: 'western-europe', fellBack: true });
    expect(planned[0].record.theatre).toBe('western-europe');
  });
  test('pointErrors rejects swapped or non-finite coordinates', () => {
    expect(pointErrors([49, 200])).not.toEqual([]);
    expect(pointErrors([NaN, 1])).not.toEqual([]);
    expect(pointErrors([1, 2, 3])).not.toEqual([]);
  });
});
