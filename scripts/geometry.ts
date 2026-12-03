/** Structural validation of GeoJSON geometry (RFC 7946). Returns a list of problems; empty means valid. */

const isPos = (p: unknown): p is number[] =>
  Array.isArray(p) && p.length >= 2 && p.length <= 3 && p.every((n) => typeof n === 'number' && Number.isFinite(n));

function checkPos(p: unknown, at: string, out: string[]): void {
  if (!isPos(p)) { out.push(`${at}: expected a position [lon, lat], got ${JSON.stringify(p)?.slice(0, 40)}`); return; }
  const [lon, lat] = p;
  if (!(lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90)) out.push(`${at}: invalid coordinate [${lon}, ${lat}] (GeoJSON is [lon, lat])`);
}

function checkRing(r: unknown, at: string, out: string[]): void {
  if (!Array.isArray(r)) { out.push(`${at}: ring must be an array of positions`); return; }
  if (r.length < 4) out.push(`${at}: ring needs at least 4 positions, has ${r.length}`);
  r.forEach((p, i) => checkPos(p, `${at}[${i}]`, out));
  const a = r[0], b = r[r.length - 1];
  if (isPos(a) && isPos(b) && (a[0] !== b[0] || a[1] !== b[1])) out.push(`${at}: ring is not closed (first position != last)`);
}

function checkPolygon(c: unknown, at: string, out: string[]): void {
  if (!Array.isArray(c) || c.length === 0) { out.push(`${at}: Polygon needs an array of rings`); return; }
  c.forEach((ring, i) => {
    if (isPos(ring)) { out.push(`${at}[${i}]: found a position where a ring is expected (Polygon coordinates must be [[[lon,lat],...]])`); return; }
    if (Array.isArray(ring) && isPos(ring[0])) checkRing(ring, `${at}[${i}]`, out);
    else if (Array.isArray(ring) && ring.length > 0 && Array.isArray(ring[0])) {
      out.push(`${at}[${i}]: ring entries must be positions`);
    } else checkRing(ring, `${at}[${i}]`, out);
  });
  // A flat ring [[lon,lat],...] makes every "ring" a position; report once, clearly.
  if (c.every(isPos)) {
    out.length = 0;
    out.push(`${at}: Polygon coordinates are a flat ring; wrap as [[[lon,lat],...]]`);
  }
}

export function geometryErrors(g: { type: string; coordinates: unknown }): string[] {
  const out: string[] = [];
  const c = g.coordinates;
  switch (g.type) {
    case 'Point': checkPos(c, 'coordinates', out); break;
    case 'LineString':
      if (!Array.isArray(c) || c.length < 2) out.push('coordinates: LineString needs at least 2 positions');
      else c.forEach((p, i) => checkPos(p, `coordinates[${i}]`, out));
      break;
    case 'Polygon': checkPolygon(c, 'coordinates', out); break;
    case 'MultiPolygon':
      if (!Array.isArray(c) || c.length === 0) out.push('coordinates: MultiPolygon needs an array of polygons');
      else c.forEach((poly, i) => checkPolygon(poly, `coordinates[${i}]`, out));
      break;
    default: out.push(`unsupported geometry type "${g.type}"`);
  }
  return out;
}
