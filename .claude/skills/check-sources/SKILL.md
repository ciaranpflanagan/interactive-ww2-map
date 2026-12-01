---
name: check-sources
description: Independently verify every citation in a data PR against its source, fix or remove unsupported claims, and mark the exact commit verified so it can merge. Use when invoked as /check-sources #N (N = PR number) or asked to use the check-sources skill.
---

# Check sources (independent verifier)

You are the skeptic. Assume nothing in the PR is right until you have seen the source say it.
You did not write this PR. Don't trust its PR body; trust only what you fetch.

1. Check out the PR branch. List every changed event record and every `cite` in it.
2. For each claim (field value plus its cites):
   - Fetch the source (URL from `data/sources/<id>.json`) and find the locator.
   - Verdict: **supported**, **partially supported** (e.g. the number differs or the date is off by a day),
     **unsupported** (the source doesn't say it), or **unverifiable** (the source can't be fetched).
   - Check the `quote` actually appears in the source.
   - Check the coordinates against the described place (is "Pointe du Hoc" actually on the cliffs west of Omaha?).
3. Fix what you can on the branch: correct values to match the source, adjust ranges, and **remove** claims that are
   unsupported or unverifiable (list each one you removed in your comment). Never add new claims; that's the researcher's job.
4. Decide:
   - **Verified**: every remaining claim is supported. Set `review.status` to `"agent-checked"` on the changed records.
   - **Needs the maintainer**: only for a real judgement call you must not make, for example: removing unverifiable claims
     would gut the record; reputable sources conflict in a way a range can't express; a modelling, tone or licensing
     question. Leave `review.status` as is, add the `needs-human` label, and ask one specific question.
     Don't add `needs-human` for anything you can resolve yourself.
5. Merge origin/main in if the branch is behind (merge, don't rebase). `npm run data:validate && npm run check && npm run test:e2e`
   must pass.
6. **Only if verified**, make your final commit carry the verification trailer, so the data-gate can pass on that exact commit:
   ```
   git commit --allow-empty -m "check-sources: verified PR #<n>" -m "Sources-Verified: <your session link>"
   ```
   (or add the trailer to your last fix commit). It must be the PR's head commit: if anything is pushed after it, the
   gate fails until a check runs again. Push.
7. Comment on the PR with a verification table (claim | source | locator | verdict | note), the fixes and removals you
   made, and the outcome (verified, or the question for the maintainer). Start the comment with the line
   `<!-- check-sources -->` so the foreman can tell the check ran. A verified PR then merges itself (automerge).
