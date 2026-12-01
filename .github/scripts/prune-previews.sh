#!/usr/bin/env bash
# Delete Static Web Apps preview environments whose pull request is no longer open.
#
# Why: automerge merges with GITHUB_TOKEN, and events caused by GITHUB_TOKEN don't trigger workflows,
# so deploy.yml's `action: close` job never runs for automerged PRs and their previews pile up until
# the Free plan's staging-environment limit blocks every new preview.
#
# Inputs (env): SITE_NAME, RESOURCE_GROUP; GH_TOKEN and GH_REPO for `gh`.
# Never fatal: any problem is logged as a warning and the script exits 0, so a pruning hiccup
# cannot fail a production deploy. When in doubt it deletes nothing.
set -uo pipefail

warn() { echo "::warning::prune-previews: $*"; }

: "${SITE_NAME:?}" "${RESOURCE_GROUP:?}"

# `az staticwebapp environment list` returns the build resources of the site: each has `name`
# (the environment name; "default" is production, PR previews are named after the PR number).
envs_json=$(az staticwebapp environment list -n "$SITE_NAME" -g "$RESOURCE_GROUP" -o json) \
  || { warn "could not list environments; nothing deleted"; exit 0; }

# If the open-PR list can't be read, an empty list would look like "every PR is closed". Stop instead.
open_json=$(gh pr list --state open --limit 1000 --json number) \
  || { warn "could not list open PRs; nothing deleted"; exit 0; }
open_prs=$(jq -r '.[].number' <<<"$open_json") \
  || { warn "could not parse open PR list; nothing deleted"; exit 0; }

# Only purely numeric names are candidates. "default" (production) and any non-PR environment
# (e.g. a branch environment) never match, so they are never touched.
names=$(jq -r '.[].name | select(test("^[0-9]+$"))' <<<"$envs_json") \
  || { warn "could not parse environment list; nothing deleted"; exit 0; }

kept=0; deleted=0; failed=0
for name in $names; do
  if grep -qx "$name" <<<"$open_prs"; then
    echo "keep:   preview $name (PR #$name is open)"; kept=$((kept + 1))
  elif az staticwebapp environment delete -n "$SITE_NAME" -g "$RESOURCE_GROUP" \
        --environment-name "$name" --yes; then
    echo "delete: preview $name (PR #$name is not open)"; deleted=$((deleted + 1))
  else
    warn "failed to delete preview $name"; failed=$((failed + 1))
  fi
done
echo "prune-previews: kept $kept, deleted $deleted, failed $failed"
exit 0
