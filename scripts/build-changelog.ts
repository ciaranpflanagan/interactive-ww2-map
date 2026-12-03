/**
 * Writes public/data/changelog.json: what changed on the site, grouped by UTC day, newest first.
 * Sources: `git log --first-parent` (every merged PR is one squash commit; its message is PR title + PR body) and
 * changelog/history.json (reader-friendly backfill keyed by commit SHA, which takes precedence).
 * Never fails: with no usable git history (a shallow or absent checkout) the backfilled entries are still written.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.ts';
import { buildChangelog, type HistoryEntry, type RawEntry } from './changelog-lib.ts';

const SEP = '\x1e', END = '\x1f';

function gitEntries(): RawEntry[] {
  try {
    const ref = ['main', 'origin/main'].find((r) => { try { execFileSync('git', ['rev-parse', '--verify', '-q', r], { cwd: ROOT, stdio: 'ignore' }); return true; } catch { return false; } }) ?? 'HEAD';
    const out = execFileSync('git', ['log', '--first-parent', '--date=format-local:%Y-%m-%d', `--format=%H${SEP}%cd${SEP}%s${SEP}%b${END}`, ref],
      { cwd: ROOT, encoding: 'utf8', env: { ...process.env, TZ: 'UTC' }, maxBuffer: 64 * 1024 * 1024 });
    return out.split(END).map((r) => r.replace(/^\n/, '')).filter(Boolean).map((r) => {
      const [sha, date, subject, body] = r.split(SEP);
      return { sha, date, subject, body: body ?? '' };
    });
  } catch (e) {
    console.warn(`changelog: no git history (${(e as Error).message.split('\n')[0]}); using the backfilled entries only`);
    return [];
  }
}

const histFile = join(ROOT, 'changelog/history.json');
const history: Record<string, HistoryEntry> = existsSync(histFile) ? JSON.parse(readFileSync(histFile, 'utf8')) : {};
const days = buildChangelog(gitEntries(), history);
const out = join(ROOT, 'public/data');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'changelog.json'), JSON.stringify({ timezone: 'UTC', days }));
console.log(`built change log: ${days.reduce((n, d) => n + d.items.length, 0)} change(s) on ${days.length} day(s) -> public/data/changelog.json`);
