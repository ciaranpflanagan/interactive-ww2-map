// Generated test data, never committed as records: several thousand events spread over the theatres, so the
// per-theatre loading is exercised at the size the whole-war import (#105) will reach.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ev = any;

const MIX: [theatre: string | undefined, share: number, centre: [number, number]][] = [
  ['western-europe', 0.15, [2, 49]], ['eastern-front', 0.25, [35, 52]], ['mediterranean-north-africa', 0.15, [15, 35]],
  ['pacific', 0.25, [150, 5]], ['atlantic', 0.05, [-35, 45]], ['other', 0.05, [20, 30]], [undefined, 0.1, [10, 45]],
];
const WAR_START = Date.UTC(1939, 8, 1), WAR_DAYS = 2192;

/**
 * `template` is a real record; every generated event copies its shape (`skeleton` keeps only what a Wikidata import
 * gives: time, a point and a summary, with no facts, participants, images or modern places, a short summary and no review notes).
 */
export function generateEvents(count: number, template: Ev, { skeleton = false } = {}): Ev[] {
  return Array.from({ length: count }, (_, i) => {
    let acc = 0;
    const r = ((i * 7919) % count) / count; // deterministic spread
    const [theatre, , centre] = MIX.find(([, share]) => (acc += share) > r) ?? MIX[0];
    const day = new Date(WAR_START + ((i * 104729) % WAR_DAYS) * 86_400_000).toISOString().slice(0, 10);
    const base = skeleton
      ? { ...template, facts: undefined, participants: undefined, images: undefined, modern: undefined, review: { status: 'unreviewed' }, summary: { ...template.summary, text: template.summary.text.slice(0, 300), cite: template.summary.cite.slice(0, 1) } }
      : { ...template };
    return {
      ...base, id: `gen-${i}`, name: `Generated ${theatre ?? 'unplaced'} event ${i}`, kind: 'battle', theatre, parent: undefined, wikidata: undefined, wikipedia: undefined,
      zoom: { min: 4 }, time: { ...template.time, start: day, end: day },
      geometry: { ...template.geometry, type: 'Point', coordinates: [centre[0] + ((i * 31) % 100) / 10 - 5, centre[1] + ((i * 17) % 100) / 20 - 2.5] },
    };
  });
}
