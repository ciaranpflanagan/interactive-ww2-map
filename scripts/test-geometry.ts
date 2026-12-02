/** Unit test for scripts/geometry.ts. Run: npm run test:unit */
import assert from 'node:assert/strict';
import { geometryErrors } from './geometry.ts';

const ring = [[0, 49], [0.1, 49], [0.1, 49.1], [0, 49.1], [0, 49]];
const ok = (type: string, coordinates: unknown) => assert.deepEqual(geometryErrors({ type, coordinates }), [], `${type} should be valid`);
const bad = (type: string, coordinates: unknown, re: RegExp) => {
  const e = geometryErrors({ type, coordinates });
  assert.ok(e.length > 0 && e.some((m) => re.test(m)), `${type} ${JSON.stringify(coordinates).slice(0, 50)}: expected ${re}, got ${JSON.stringify(e)}`);
};

ok('Point', [-1.5, 49.3]);
ok('LineString', [[0, 49], [0.1, 49.1]]);
ok('Polygon', [ring]);
ok('MultiPolygon', [[ring], [ring]]);

bad('Point', [[-1.5, 49.3]], /expected a position/);
bad('Point', [-1.5], /expected a position/);
bad('Point', [-1.5, 149], /invalid coordinate/);
bad('LineString', [[0, 49]], /at least 2/);
bad('LineString', [0, 49], /at least 2|position/);
bad('Polygon', ring, /flat ring/);                                   // the Charnwood/Spring bug
bad('Polygon', [ring.slice(0, 3)], /at least 4/);
bad('Polygon', [ring.slice(0, 4)], /not closed/);
bad('Polygon', [], /array of rings/);
bad('MultiPolygon', [ring], /flat ring/);                            // polygons not nested
bad('MultiPolygon', [], /array of polygons/);
bad('Polygon', [[[0, 49], [0.1, 49], [0.1, 149], [0, 49]]], /invalid coordinate/);
bad('Circle', [0, 0], /unsupported/);
console.log('✓ geometry validator tests passed');
