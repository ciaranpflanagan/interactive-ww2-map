#!/usr/bin/env bash
# Required check. Passes when a PR changes nothing under data/, or when the PR's head commit carries a
# `Sources-Verified:` trailer, which only the independent check-sources agent adds, as its last commit after
# verifying every citation. Verification is bound to the exact commit: any later push needs a fresh check.
set -euo pipefail

changed=$(gh api --paginate "repos/$REPO/pulls/$PR/files" --jq '.[].filename')
data_changes=$(grep -E '^data/' <<<"$changed" || true)
if [[ -z "$data_changes" ]]; then
  echo "No changes under data/. Gate passes."
  exit 0
fi
echo "Data files changed:"; echo "$data_changes" | sed 's/^/  /'

msg=$(gh api "repos/$REPO/commits/$HEAD_SHA" --jq '.commit.message')
trailer=$(grep -E '^Sources-Verified: ' <<<"$msg" || true)
if [[ -n "$trailer" ]]; then
  echo "Head commit ${HEAD_SHA:0:7} is source-verified ($trailer). Gate passes."
  exit 0
fi
echo "::error::Data changes on ${HEAD_SHA:0:7} are not source-verified yet. The check-sources agent must verify this exact commit (its final commit carries a 'Sources-Verified:' trailer)."
exit 1
