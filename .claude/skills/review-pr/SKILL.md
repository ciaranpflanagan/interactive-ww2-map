---
name: review-pr
description: Independently review a code PR, fix or request fixes, and mark it review:passed so automerge can merge it. Use when invoked as /review-pr #N or asked to use the review-pr skill.
---

# Review a code PR

1. Check out the PR branch and `git fetch origin main`. If `git merge-base --is-ancestor origin/main HEAD` fails, the branch
   is behind main: rebase it yourself if that's trivial, otherwise comment asking the author to rebase and stop.
   A review of a stale branch is void. Read the linked issue's acceptance criteria.
2. Run the `/code-review` skill at `medium` effort against the PR's diff. Also check:
   - Every acceptance criterion is met (not just "the code looks fine").
   - Tests cover the change, and `npm run check && npm run test:e2e` pass.
   - For UI: open the PR preview URL (the Azure bot comments it) or run locally, take a screenshot, and look at it.
   - No new dependencies without a reason, no secrets, nothing under protected paths unless the issue required it.
3. Small, clear fixes: commit them to the branch yourself. Anything larger or arguable: leave review comments and stop
   without the label.
4. When satisfied, add the `review:passed` label. `automerge.yml` merges it once CI is green, unless it touches protected
   paths, in which case it goes to the maintainer.
5. Comment a short review summary: what you checked, what you changed.

If the PR also touches `data/`, review only the code: data is verified separately by `check-sources` and the data-gate
(a `Sources-Verified:` trailer on the head commit). Still add `review:passed` when the code is right: automerge needs
both for a mixed PR. Don't push to a data PR whose head carries `Sources-Verified:`, because that would undo the
verification; comment instead. If no `check-sources` comment exists yet, say in your review that one is needed.
