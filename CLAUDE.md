# Interactive WW2 Map

A public, sourced, interactive map of the Second World War. Scope today: the Normandy campaign, June–August 1944.
Live site: Azure Static Web Apps (see `infra/`). Roadmap: `ROADMAP.md`.

This repository is built mostly by agents ("the factory"). The maintainer is **@ciaranpflanagan**.
Roles live in `.claude/skills/`: `foreman` plans and dispatches work. The worker skills are `build-feature`, `research-event`, `check-sources` and `review-pr`.

## The non-negotiables

1. **No fact without a citation.** Every date, coordinate, number, name or sentence shown to users carries a `cite`.
   `npm run data:validate` enforces the structure; agents enforce the honesty.
2. **Never invent.** If a source can't be found for a claim, leave the claim out. Never fill gaps from memory,
   even when you're "sure". Never fabricate a page number, quote, URL or edition.
3. **Disagreement is data.** When reputable sources disagree (casualties almost always do), record a range,
   cite both ends and set `"disputed": true`. Do not pick a favourite.
4. **Quotes for numbers.** Every numeric fact needs a `quote`: a short excerpt from the source containing the number.
5. **Only the independent checker verifies data.** A data PR merges itself once a `check-sources` agent that did not
   write it has verified every citation and marked that exact commit with a `Sources-Verified:` trailer. No other agent
   may add that trailer, and an agent must never set `review.status` to `"approved"` unless the maintainer explicitly
   asked for it in the issue or PR.
6. **No copied prose.** Paraphrase. Short quotes in `cite.quote` only. Wikipedia text is CC BY-SA and copyrighted books are copyrighted.
7. **Neutral, factual tone.** No glorification, no editorialising. Atrocities and civilian losses are recorded with the same care as battles.

## Source hierarchy (prefer higher)

1. **Official histories and primary documents:** US Army Center of Military History "Green Books" and
   American Forces in Action series (public domain), the UK Official History, the Canadian Official History
   (Stacey), war diaries and after-action reports.
2. **Reputable secondary works by named historians**, cited by page.
3. **Tertiary sources:** Wikipedia, encyclopedias. Acceptable as a lead and for uncontroversial facts. Better: cite the reference Wikipedia cites, after reading it.
4. **Databases:** Wikidata, OSM. Good for identifiers and present-day locations. Wikidata-only historical facts stay `unreviewed`.

Register every source once in `data/sources/<id>.json` before citing it. **Every URL must come from a page you actually
fetched in this session**, never from memory or a guessed pattern: two such guesses broke the US Army source links.
A link cited by Wikipedia can also be dead, so fetch it too. If it can't be fetched, say so in `notes` (see `cmh-*.json`).

Wikipedia and Wikidata rate-limit this environment when several agents use them at once. Space out requests, and on
HTTP 429 wait and retry a few times instead of switching to memory.

## Data model

- `data/events/<id>.json`: one event per file, validated by `schema/event.schema.json`. `id` equals the file name.
- `theatre` (optional) places an event in a theatre of war (`western-europe`, `eastern-front`, `mediterranean-north-africa`, `pacific`, `atlantic`, `other`) for the map's theatre picker. It is a classification, not a historical claim, so it needs no `cite`.
- `track` (optional) is a timed route: `{ accuracy, points: [{ at, coordinates, cite }] }`, at least two points, each position a cited claim, `at` strictly increasing
  (an ISO date or datetime; a bare date is 00:00 UTC). The map draws it up to the timeline's time and moves a marker along it, so use it for convoys and cruises, not static axes.
- `areas` (optional) are shapes that exist only for a time (an operating area, the Atlantic air gap): a list of `{ label?, accuracy, shape: { type: Polygon|MultiPolygon, coordinates, cite }, valid: { from, to, cite } }`. The shape and its dates are separate cited claims; `from` ≤ `to`, bare dates inclusive. The map draws an area only while the timeline day is inside `valid`, beneath all other layers; use one entry per phase of an area that grows, shrinks or moves.
- `data/sources/<id>.json`: the source register, validated by `schema/source.schema.json`.
- Events form a tree via `parent` (Overlord → Normandy landings → Omaha Beach → Easy Red). `zoom.min` sets
  the level of detail: campaign ~4, operation ~5, battle ~7, beach ~8–9, sector or strongpoint ~11–13.
- `geometry.accuracy`: use `precise` only when the shape or point is drawn from a cited map or source,
  `approximate` for hand placement from a described location, and `representative` for a single point standing in for an area.
- Coordinates are GeoJSON `[longitude, latitude]`. Normandy longitudes are around -1.5 to 0.5 and latitudes around 48.5 to 49.7.
- `modern` entries (present-day places) may carry cited `facts` (e.g. a cemetery's burials), under the same rules as event facts: `cite` on every fact, a `quote` for numbers, ranges and `disputed` where sources disagree.
- `review.status`: `unreviewed` (imported or drafted) → `agent-checked` (an independent `check-sources` agent
  verified every cite) → `approved` (the maintainer personally verified it). Data reaches `main` only through the
  data-gate (source-verified head commit), and the app shows each record's status to readers.
- `npm run data:import-wikidata` seeds coarse records and never overwrites existing files.
- **Images** (`images` on an event, optional). Wikimedia Commons only (`src` on `upload.wikimedia.org`, `filePage` on `commons.wikimedia.org`).
  Allowed licences: Public domain, CC0, CC BY 4.0, CC BY-SA 4.0, CC BY 3.0, CC BY-SA 3.0, CC BY-SA 2.0. Never use fair-use or
  unclear-licence images. `alt` is required and describes what is visible. The `caption` (what, where, when) is a claim: it must be cited
  like any other fact. `credit` and `license` are shown exactly as the file page states them; do not reword them. At most one image per event is `hero`.
  Fetch the file page (or the Commons API `extmetadata`) in the session; never write a licence or author from memory.

## Code

- Vite + React 19 + TypeScript + MapLibre GL 6. Basemap: OpenFreeMap (free, no key). No backend; data is static JSON
  compiled by `scripts/build-data.ts` into `public/data/` (gitignored).
- Keep it simple: no state library, no CSS framework, no new runtime dependencies without a reason in the PR.
- `npm run check` (validate data, typecheck, build) and `npm run test:e2e` must pass before a PR is opened.
  UI changes: add or extend a Playwright test, and look at a screenshot yourself before claiming it works.
- In Claude cloud sessions, Node's `fetch` needs `NODE_USE_ENV_PROXY=1` to reach the internet (e.g. for the Wikidata import).
  `playwright.config.ts` already routes the browser through the proxy.

## Workflow

- Work arrives as GitHub issues. Branch `agent/<issue>-<slug>`, one issue per PR, PR body says `Closes #<n>`
  and has a `Changelog:` line: one reader-friendly sentence for the "What's new" page (`Changelog: none` for pure infra/test/docs
  changes; with no line the PR title is used). The site's change log is built from git history plus `changelog/history.json`.
- Small PRs. If an issue turns out big, finish a coherent slice and open follow-up issues.
- Labels: `agent:ready`, `agent:in-progress`, `needs-human`, `review:passed`, `data`, `feature`, `bug`, `correction`, `infra`, `epic`.
- `needs-human` is the maintainer's to-do list. Add it to anything only they can move forward (a decision, a data PR
  verified by check-sources, a PR touching protected paths). Don't add it to anything that agents can still progress.
- **Blocked on the maintainer? Say so on GitHub before stopping.** If a worker can't continue without the maintainer
  (a permission prompt or denial in its session, a decision, a credential), it labels its issue (or PR, if one exists)
  `needs-human` and comments exactly what's needed and where (e.g. the session link to approve in). A block that only
  exists inside a session is invisible on the maintainer's to-do list. Remove the label when work resumes.
- Data PRs flow: `research-event` opens it → it starts `check-sources` → the checker fixes or removes what the sources
  don't support and, if everything left is supported, ends with a `Sources-Verified:` commit → the data-gate passes →
  automerge merges. A judgement call it can't make → `needs-human` with one specific question.
- Merging (`.github/workflows/automerge.yml`): once CI is green, code changes need `review:passed` and data changes need
  the data-gate. PRs touching `schema/`, `.github/`, `infra/`, `.claude/`, `CLAUDE.md` or `package-lock.json`, or labelled
  `needs-human`, always wait for the maintainer.
- Azure resources are created only from `infra/**/*.bicep`. Never use the portal, and never create resources from CLI commands.
- **Models per role.** Whoever starts a worker session sets its model (the session tool's `model` field):

  | Role | Model |
  |---|---|
  | `build-feature`, `review-pr`, `research-event` | `sonnet` |
  | `check-sources` | `opus` (the last check before the maintainer; accuracy over cost) |
  | Housekeeping sessions (creating issues, labels, comments only) | `haiku` |

  The maintainer may name a different model in an issue or PR comment for a particular task; follow that.
- Use whatever GitHub tooling the session provides (GitHub tools, or `gh` if authenticated). If you have none, stop and report that in your final message instead of guessing.
