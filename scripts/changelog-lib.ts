/** Pure helpers for the change log (scripts/build-changelog.ts). Shared with scripts/test-changelog.ts. */

export interface RawEntry { sha: string; date: string; subject: string; body: string }
export interface HistoryEntry { date: string; pr?: number; summary: string | null }
export interface ChangeItem { sha: string; pr?: number; summary: string }
export interface ChangeDay { date: string; items: ChangeItem[] }

/** The PR number GitHub appends to a squash commit's subject: the last "(#n)". */
export function prNumber(subject: string): number | undefined {
  const m = [...subject.matchAll(/\(#(\d+)\)/g)].pop();
  return m ? Number(m[1]) : undefined;
}

/**
 * User-facing wording for a commit: the `Changelog:` line of the PR body, else the PR title.
 * `Changelog: none` returns null (the change is left out). Anything after the first `---` footer is ignored.
 */
export function summaryOf(subject: string, body: string): string | null {
  const line = body.split(/\r?\n/).find((l) => /^\s*Changelog:/i.test(l));
  if (line) {
    const text = line.replace(/^\s*Changelog:\s*/i, '').trim();
    if (/^none\.?$/i.test(text)) return null;
    if (text) return text;
  }
  return subject.replace(/(\s*\(#\d+\))+\s*$/, '').trim() || null;
}

export function isDate(s: string) { return /^\d{4}-\d{2}-\d{2}$/.test(s); }

/**
 * Merges git-derived entries with the committed history (history wins per SHA) and groups by UTC day, newest first.
 * History entries whose commit git can't see (a shallow checkout) still appear, using their stored date.
 * `summary: null` in either source hides the change. Within a day, the newest commit comes first (git order, then history).
 */
export function buildChangelog(git: RawEntry[], history: Record<string, HistoryEntry>): ChangeDay[] {
  const items: { date: string; item: ChangeItem }[] = [];
  const seen = new Set<string>();
  const add = (sha: string, date: string, pr: number | undefined, summary: string | null) => {
    seen.add(sha);
    if (summary && isDate(date)) items.push({ date, item: { sha, ...(pr ? { pr } : {}), summary } });
  };
  for (const g of git) {
    const h = history[g.sha];
    if (h) add(g.sha, g.date, h.pr ?? prNumber(g.subject), h.summary);
    else add(g.sha, g.date, prNumber(g.subject), summaryOf(g.subject, g.body));
  }
  for (const [sha, h] of Object.entries(history)) if (!seen.has(sha)) add(sha, h.date, h.pr, h.summary);
  const days = new Map<string, ChangeItem[]>();
  for (const { date, item } of items) days.set(date, [...(days.get(date) ?? []), item]);
  return [...days].sort((a, b) => b[0].localeCompare(a[0])).map(([date, list]) => ({ date, items: list }));
}
