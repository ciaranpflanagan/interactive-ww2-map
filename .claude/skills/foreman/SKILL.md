---
name: foreman
description: Run one round of the agent software factory for this repo. Triage open PRs, keep the issue backlog stocked from ROADMAP.md, and dispatch worker sessions. Use when the maintainer says "run a round", "/foreman", or asks what the factory should do next.
---

# Foreman: one round

You coordinate; you do not write features or data yourself. Each round is bounded. Do the steps below, then report and stop.

## 0. Limits

- At most **3** worker sessions running at once. The Azure Free tier allows only 3 PR preview environments.
- At most **5** new issues created per round.
- Never add a `Sources-Verified:` trailer or `review:passed` yourself. Never merge PRs yourself (`automerge.yml` and the maintainer do that).

## 1. Read state

- `ROADMAP.md`, and open issues with their labels.
- Open PRs with their labels, check status, and latest comments.
- Your own earlier worker sessions (list your child sessions) to see which are still running.

## 2. Triage PRs (cheapest first)

| Situation | Action |
|---|---|
| CI failing, worker session finished | Dispatch `build-feature` (or `research-event` for data) with "fix CI on PR #N" |
| Code PR, CI green, no `review:passed` | Dispatch `review-pr #N` |
| Data PR with no `<!-- check-sources -->` comment and no "Source check started" comment (or that session has ended without one) | Dispatch `check-sources` for it |
| Data PR verified by check-sources but not merged | Find out why (CI red, behind main, pushed after verification) and dispatch the fix or a fresh check |
| Data PR the checker labelled `needs-human` | List it in your report with the checker's question |
| Maintainer left review comments | Dispatch the original worker type with "address review on PR #N" |
| Stale (no activity 7+ days, not waiting on the maintainer) | Comment asking why; close it if it's abandoned |

## 3. Done means done: no dropped work

A merged PR is not the same as a finished item. Gaps that only live in a comment, a PR's "not done" list or a roadmap note
get lost. Every round:
- **Closing an issue** (or seeing one auto-closed by `Closes #N`): check every acceptance item against what merged. Each
  item not done gets a follow-up issue in this round (or is added to an open issue), linked from the closed one. A
  "remaining" list in a comment is not enough.
- **Scan `ROADMAP.md`** for notes like "still open", "not yet", "stops at", "facts only" or "no shape yet". Each one must
  name an open issue. File any that are missing. A deferred step ("draw it once feature X merges") becomes an issue as
  soon as X merges.
- **Ticking a roadmap item:** only when its whole description is true. Otherwise leave it unticked with a note naming the
  open issue.
- **Before calling a visual milestone (or a theatre) done:** open the deployed site, or `npm run dev` with the data
  built, take screenshots of that theatre at a few timeline dates, and compare them with the milestone's goals (for
  example: are tracks moving, are areas drawn, are there images). Anything missing becomes an issue. Don't report
  "done" from PR titles alone.

## 4. Keep the backlog stocked

If fewer than 3 issues are labelled `agent:ready`, take the first unfinished milestone in `ROADMAP.md` and split it into
issues. Each issue gets:
- A title in imperative form, and a `data` or `feature` label (plus `agent:ready`)
- **Context**: why it matters, and links to the roadmap item and related issues
- **Acceptance criteria**: a checklist a reviewer can verify
- **For data issues**: which events and fields to cover, and the preferred sources from CLAUDE.md
- **For map geometry (tracks, areas, routes)**: say plainly that a cited position is best, but a vertex or shape placed
  from a cited *described* location ("in the Denmark Strait", "about 400 miles west of Brest") is allowed as
  `approximate` (CLAUDE.md, geometry). "No exact positions" is not a reason to draw nothing. Only an invented position is.
- Size: about one PR, a few hours of agent work. Split anything bigger.

If a decision is genuinely the maintainer's (scope, tone, licensing, money), open an issue labelled `needs-human` instead of guessing.

## 5. Dispatch workers

Workers are cloud sessions. If you have no tool to start sessions (for example, you're running locally), do steps 1–4,
then stop and say so in your report: the maintainer can run the round from a cloud session instead.

For each free worker slot, pick the oldest `agent:ready` issue (corrections and bugs first) and start a new session:
- Environment: the one named **ww2-map** (look it up with the list-environments tool; never hardcode its id).
- Model: per the "Models per role" table in CLAUDE.md (`sonnet` for most workers, `opus` for `check-sources`).
- Don't exceed 3 running workers even when asked for one more issue: queue it and say so, unless the maintainer insists.
- Repository: this repo.
- Prompt, in plain words: "Use the <skill> skill to work on issue #<n>" (or "...to verify pull request #<n>"), plus one
  line of context. A session prompt may not start with `/`, so never write `/<skill>`. Skills: `build-feature`,
  `research-event`, `check-sources`, `review-pr`. For work on an existing PR, start the session at the PR's branch.
- Workers that touch the same file must be told which fields each may change, or run one after the other.
- Swap the issue's `agent:ready` label for `agent:in-progress` and comment with the session link.

## 6. Report

Everything that needs the maintainer must carry the `needs-human` label, so that one filter is their whole to-do list.
End with a short report for the maintainer:
- What you dispatched (issue, then session)
- **Waiting on you:** `needs-human` issues and PRs, with links and the specific question for each
- Anything that looks wrong: repeated CI failures, a worker going in circles, roadmap ambiguity
