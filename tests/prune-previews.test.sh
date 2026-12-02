#!/usr/bin/env bash
# Tests .github/scripts/prune-previews.sh with mocked `az` and `gh`. Run: bash tests/prune-previews.test.sh
set -uo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/bin"
cat > "$tmp/bin/az" <<'MOCK'
#!/usr/bin/env bash
echo "az $*" >> "$MOCK_LOG"
case "$*" in
  "staticwebapp environment list"*) [[ -n "${AZ_LIST_FAIL:-}" ]] && exit 1; cat "$MOCK_ENVS" ;;
  "rest --method delete"*) [[ "$*" == *"/builds/${AZ_DELETE_FAIL:-none}?"* ]] && exit 1; exit 0 ;;
esac
MOCK
cat > "$tmp/bin/gh" <<'MOCK'
#!/usr/bin/env bash
[[ -n "${GH_FAIL:-}" ]] && exit 1
cat "$MOCK_PRS"
MOCK
chmod +x "$tmp/bin/"*
export PATH="$tmp/bin:$PATH" MOCK_LOG="$tmp/log" MOCK_ENVS="$tmp/envs" MOCK_PRS="$tmp/prs" SITE_NAME=site RESOURCE_GROUP=rg
fail=0
run() { : > "$MOCK_LOG"; bash "$here/.github/scripts/prune-previews.sh" > "$tmp/out" 2>&1; echo "exit=$?" >> "$tmp/out"; }
deleted() { grep '^az rest --method delete' "$MOCK_LOG" | grep -o '/builds/[0-9a-z-]*' | cut -d/ -f3 | sort | tr '\n' ' '; }
check() { if [[ "$2" == "$3" ]]; then echo "ok   $1"; else echo "FAIL $1: got '$2' want '$3'"; fail=1; fi; }

echo '[{"name":"default"},{"name":"12"},{"name":"67"},{"name":"68"},{"name":"feature-x"}]' > "$MOCK_ENVS"
echo '[{"number":67}]' > "$MOCK_PRS"
run; check "deletes closed PR previews only" "$(deleted)" "12 68 "
check "exits 0" "$(tail -1 "$tmp/out")" "exit=0"
check "no polling CLI delete" "$(grep -c 'environment delete' "$MOCK_LOG")" "0"
check "url targets this site" "$(grep -c 'resourceGroups/rg/providers/Microsoft.Web/staticSites/site/builds/' "$MOCK_LOG")" "2"

echo '[]' > "$MOCK_PRS"; run
check "never deletes default or non-numeric" "$(deleted)" "12 67 68 "

echo '[{"number":12},{"number":67},{"number":68}]' > "$MOCK_PRS"; run
check "all open: deletes nothing" "$(deleted)" ""

echo '[]' > "$MOCK_PRS"; GH_FAIL=1 run
check "gh failure: deletes nothing" "$(deleted)" ""; check "gh failure: exit 0" "$(tail -1 "$tmp/out")" "exit=0"

AZ_LIST_FAIL=1 run
check "az list failure: deletes nothing" "$(deleted)" ""; check "az list failure: exit 0" "$(tail -1 "$tmp/out")" "exit=0"

AZ_DELETE_FAIL=67 run
check "one delete failing doesn't stop the rest" "$(deleted)" "12 67 68 "; check "delete failure: exit 0" "$(tail -1 "$tmp/out")" "exit=0"
exit $fail
