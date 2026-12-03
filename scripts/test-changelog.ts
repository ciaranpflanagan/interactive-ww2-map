/** Unit test for scripts/changelog-lib.ts. Run: npm run test:unit */
import assert from 'node:assert/strict';
import { buildChangelog, prNumber, summaryOf } from './changelog-lib.ts';

assert.equal(prNumber('Add a thing (#119) (#122)'), 122);
assert.equal(prNumber('No number'), undefined);
assert.equal(summaryOf('Add a thing (#5)', 'Closes #4\n\nChangelog: Added a thing for readers.\n'), 'Added a thing for readers.');
assert.equal(summaryOf('Fix CI (#6)', 'Changelog: none'), null);
assert.equal(summaryOf('Add a thing (#5)', 'Closes #4'), 'Add a thing');
assert.equal(summaryOf('Add a thing (#5)', 'Changelog:   '), 'Add a thing');

const git = [
  { sha: 'c', date: '2026-12-03', subject: 'Newest (#3)', body: 'Changelog: Newest, reworded.' },
  { sha: 'b', date: '2026-12-03', subject: 'Infra only (#2)', body: 'Changelog: none' },
  { sha: 'a', date: '2026-12-01', subject: 'Oldest (#1)', body: '' },
];
const days = buildChangelog(git, { a: { date: '2026-12-01', pr: 1, summary: 'Oldest, from history.' }, z: { date: '2026-11-30', pr: 9, summary: 'Not visible to git.' }, y: { date: '2026-12-03', summary: null } });
assert.deepEqual(days, [
  { date: '2026-12-03', items: [{ sha: 'c', pr: 3, summary: 'Newest, reworded.' }] },
  { date: '2026-12-01', items: [{ sha: 'a', pr: 1, summary: 'Oldest, from history.' }] },
  { date: '2026-11-30', items: [{ sha: 'z', pr: 9, summary: 'Not visible to git.' }] },
]);
assert.deepEqual(buildChangelog([], {}), []);
console.log('changelog tests passed');
