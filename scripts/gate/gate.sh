#!/usr/bin/env bash
# Staged fail-fast gate for a working tree (issue 464). Docs: scripts/gate/README.md.
#
#   bash scripts/gate/gate.sh [--all] [--base <ref>]
#
# Checks the repository this script lives in, stage by stage, and stops at the first failing stage:
#   stage0  conflict markers, ruff format/check, migration graph, i18n tests, docs index (seconds)
#   then, as one parallel group: ESLint and the api-client diff (stage0), tsc (stage1)
#   stage2  web Vitest (--bail=1) and mobile node tests in parallel; the first failure stops both
# Checks are limited to what the change touches (files changed against the merge base with --base,
# default origin/develop, plus uncommitted and untracked files); --all checks everything.
# Last line: GATE_GREEN or GATE_FAILED <stage> <check>. Exit 0 green, 1 failed, 64 bad usage.
set -uo pipefail
# Git Bash rewrites arguments and variables that look like POSIX paths (`/api/v1`); keep them as is.
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BASE="origin/develop"
ALL=0
RUFF="${GATE_RUFF:-uvx ruff@0.17.3}"

ESLINT_WEB_THREADS="${GATE_ESLINT_WEB_THREADS:-4}"
MOBILE_CONCURRENCY="${GATE_MOBILE_CONCURRENCY:-2}"
# Workers for the two suites together stay at what Vitest alone used in the serial gate (CPUs - 1):
# same RAM ceiling as before, and the light mobile suite no longer waits for its turn.
CPUS=$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)
VITEST_WORKERS="${GATE_VITEST_WORKERS:-$(( CPUS - 1 - MOBILE_CONCURRENCY > 1 ? CPUS - 1 - MOBILE_CONCURRENCY : 1 ))}"

usage() { sed -n '2,12p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }
while [ $# -gt 0 ]; do
  case "$1" in
    --all) ALL=1 ;;
    --base) BASE="${2:?--base needs a ref}"; shift ;;
    -h | --help) usage; exit 0 ;;
    *) echo "unknown argument: $1" >&2; usage >&2; exit 64 ;;
  esac
  shift
done
cd "$ROOT" || exit 1
LOGDIR="$(mktemp -d "${TMPDIR:-/tmp}/wolbachia-gate.XXXXXX")"
GATE_START=$SECONDS

# ---------------------------------------------------------------------------------------------
# Scope: which areas the change touches.
# ---------------------------------------------------------------------------------------------
if ! MERGE_BASE="$(git merge-base "$BASE" HEAD 2>/dev/null)"; then
  echo "base ref '$BASE' not found (git fetch origin?)"
  echo "GATE_FAILED setup base"
  exit 1
fi
CHANGED="$( { git diff --name-only "$MERGE_BASE"; git ls-files --others --exclude-standard; } | sort -u)"

WEB=$ALL MOBILE=$ALL PACKAGES=$ALL BACKEND=$ALL API_CLIENT=$ALL
if [ "$ALL" -eq 0 ]; then
  while IFS= read -r file; do
    [ -n "$file" ] || continue
    case "$file" in
      web/*) WEB=1 ;;
      mobile/*) MOBILE=1 ;;
      packages/api-client/*) API_CLIENT=1; WEB=1; MOBILE=1; PACKAGES=1 ;;
      packages/*) WEB=1; MOBILE=1; PACKAGES=1 ;;
      backend/*schema* | backend/*openapi* | backend/*spectacular*)
        BACKEND=1; API_CLIENT=1; WEB=1; MOBILE=1; PACKAGES=1 ;;
      backend/*) BACKEND=1; API_CLIENT=1 ;;
      # Documentation, design exports, issue mirrors, agent prompts and CI workflows: no JS or
      # Python check depends on them (the docs index check below always runs).
      docs/* | design/* | issues/* | spikes/* | .claude/* | .github/* | *.md) ;;
      # Root config, lockfiles, scripts/ (this gate included) and anything unknown: everything.
      *) WEB=1; MOBILE=1; PACKAGES=1; BACKEND=1; API_CLIENT=1 ;;
    esac
  done <<<"$CHANGED"
fi
JS=$((WEB | MOBILE | PACKAGES))
ESLINT_TARGETS=""
[ "$WEB" -eq 1 ] && ESLINT_TARGETS+=" web"
[ "$PACKAGES" -eq 1 ] && ESLINT_TARGETS+=" packages"
[ "$MOBILE" -eq 1 ] && ESLINT_TARGETS+=" mobile"
ESLINT_TARGETS="${ESLINT_TARGETS# }"

echo "gate: $(git rev-parse --short HEAD) vs $BASE ($(git rev-parse --short "$MERGE_BASE")), $(grep -c . <<<"$CHANGED") changed files"
echo "scope: web=$WEB mobile=$MOBILE packages=$PACKAGES backend=$BACKEND api-client=$API_CLIENT all=$ALL"

# ---------------------------------------------------------------------------------------------
# Job runner: runs checks in parallel, each into its own log; the first failure kills the rest.
# ---------------------------------------------------------------------------------------------
set -m # each background job gets its own process group, so a whole tree can be stopped (Linux)

kill_tree() {
  local pid=$1
  if [ -r "/proc/$pid/winpid" ]; then # Git Bash: stop the Windows process tree (node workers)
    taskkill /F /T /PID "$(cat "/proc/$pid/winpid")" >/dev/null 2>&1
  else
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null
  fi
}

RUNNING_PIDS=()
cleanup() {
  for pid in "${RUNNING_PIDS[@]}"; do kill_tree "$pid"; done
}
trap 'cleanup; echo "GATE_FAILED interrupted"; exit 130' INT TERM

show_failure() {
  local name=$1 log="$LOGDIR/$1.log"
  echo "----- $name (last 40 lines; full log: $log)"
  if [ "$name" = "web-tests" ]; then grep -E "FAIL|?|AssertionError" "$log" | head -12; echo "-----"; fi
  tail -n 40 "$log"
  echo "-----"
}

# Extra success conditions: a suite that exits 0 without its summary line counts as failed.
summary_ok() {
  local log="$LOGDIR/$1.log"
  case "$1" in
    mobile-tests) grep -qE "^# fail 0" "$log" ;;
    web-tests) grep -qE "Test Files .*passed" "$log" && ! grep -E "Test Files|Tests " "$log" | grep -q failed ;;
    *) true ;;
  esac
}

FAILED_CHECK=""
# run_jobs <name> <command> [<name> <command>]...: all run at once; returns 1 on the first failure.
run_jobs() {
  local -A started=()
  local -A names=()
  local pid name
  RUNNING_PIDS=()
  while [ $# -gt 0 ]; do
    name=$1
    bash -c "$2" >"$LOGDIR/$name.log" 2>&1 </dev/null &
    pid=$!
    RUNNING_PIDS+=("$pid")
    started[$pid]=$SECONDS
    names[$pid]=$name
    shift 2
  done
  while [ ${#RUNNING_PIDS[@]} -gt 0 ]; do
    local still=()
    for pid in "${RUNNING_PIDS[@]}"; do
      if kill -0 "$pid" 2>/dev/null; then still+=("$pid"); continue; fi
      wait "$pid"
      local rc=$?
      name=${names[$pid]}
      local took=$((SECONDS - started[$pid]))
      if [ "$rc" -eq 0 ] && summary_ok "$name"; then
        printf '  ok    %-18s %4ss\n' "$name" "$took"
      else
        printf '  FAIL  %-18s %4ss (exit %s)\n' "$name" "$took" "$rc"
        FAILED_CHECK=$name
        RUNNING_PIDS=()
        for other in "${!names[@]}"; do
          if [ "$other" != "$pid" ] && kill -0 "$other" 2>/dev/null; then
            kill_tree "$other"
            wait "$other" 2>/dev/null
            printf '  stop  %-18s (stopped after %s failed)\n' "${names[$other]}" "$name"
          fi
        done
        show_failure "$name"
        return 1
      fi
    done
    RUNNING_PIDS=("${still[@]}")
    [ ${#RUNNING_PIDS[@]} -gt 0 ] && sleep 1
  done
  return 0
}

STAGE=""
STAGE_START=0
begin_stage() {
  STAGE=$1
  STAGE_START=$SECONDS
  echo "== $STAGE: $2"
}
end_stage() { echo "== $STAGE ok ($((SECONDS - STAGE_START))s)"; }
# check <name> <command>...: runs serially inside the current stage; stops the gate on failure.
check() {
  run_jobs "$@" && return 0
  echo "== $STAGE failed ($((SECONDS - STAGE_START))s)"
  echo "GATE_FAILED $STAGE $FAILED_CHECK"
  exit 1
}
skip() { printf '  skip  %-18s (%s)\n' "$1" "$2"; }

# ---------------------------------------------------------------------------------------------
# Stage 0: seconds. Cheapest first.
# ---------------------------------------------------------------------------------------------
begin_stage stage0 "fast checks, one by one"

# Changed files that still exist (deleted files cannot hold markers or need formatting).
while IFS= read -r f; do [ -n "$f" ] && [ -f "$f" ] && printf '%s\n' "$f"; done <<<"$CHANGED" >"$LOGDIR/changed.txt"
export LOGDIR ALL
conflict_markers() {
  local marker='^(<<<<<<<|>>>>>>>)( |$)' hits
  if [ "$ALL" -eq 1 ]; then
    hits="$(git grep -nIE "$marker")"
  else
    hits="$(xargs -r -d '\n' grep -nHIE "$marker" -- <"$LOGDIR/changed.txt")"
  fi
  [ -z "$hits" ] || { echo "$hits"; return 1; }
}
api_client_drift() {
  # Fingerprint before and after, so uncommitted client edits in a dev tree do not count as drift.
  local files="packages/api-client/openapi.yaml packages/api-client/src/generated/schema.ts"
  local before after
  before="$(git hash-object $files)" && npm run -s api:generate && after="$(git hash-object $files)" || return 1
  if [ "$before" != "$after" ]; then
    echo "CLIENT_DRIFT: packages/api-client is out of date; commit the regenerated files (npm run api:generate)"
    git diff --stat -- packages/api-client
    return 1
  fi
}
export -f conflict_markers api_client_drift
check conflict-markers conflict_markers

if [ "$BACKEND" -eq 1 ]; then
  if [ "$ALL" -eq 1 ]; then
    PY_TARGETS="."
  else
    PY_TARGETS="$(grep -E '^backend/.*\.py$' "$LOGDIR/changed.txt" | sed 's#^backend/##' | tr '\n' ' ')"
  fi
  if [ -n "${PY_TARGETS// /}" ]; then
    # --force-exclude: files passed by name still honour pyproject excludes (migrations).
    check ruff-format "cd backend && $RUFF format --check --force-exclude $PY_TARGETS"
    check ruff-check "cd backend && $RUFF check --force-exclude $PY_TARGETS"
  else
    skip ruff "no changed .py files"
  fi
  check migrations "node scripts/gate/check-migrations.mjs"
else
  skip ruff "no backend/ changes"
  skip migrations "no backend/ changes"
fi

if [ "$JS" -eq 1 ]; then
  check i18n-tests "cd packages/i18n && npm test"
else
  skip i18n-tests "no web/mobile/packages changes"
fi

if node -e "process.exit(require('./package.json').scripts?.['docs:index:check'] ? 0 : 1)"; then
  check docs-index "npm run -s docs:index:check"
else
  skip docs-index "no docs:index:check script"
fi

end_stage

# ---------------------------------------------------------------------------------------------
# Slow static checks: the rest of stage 0 (ESLint, api-client drift) and stage 1 (tsc) run as one
# parallel group. ESLint takes minutes on web (typed linting), so waiting for it before starting
# tsc put both on the critical path. The first failure still stops the whole group, and it is
# reported under its own stage.
# ---------------------------------------------------------------------------------------------
begin_stage "stage0+1" "ESLint, api-client drift and tsc in parallel"
STATIC=()
# One ESLint process per folder; web (the largest) also lints on worker threads.
for target in $ESLINT_TARGETS; do
  threads=off
  [ "$target" = "web" ] && threads="$ESLINT_WEB_THREADS"
  STATIC+=("eslint-$target" "npx eslint $target --max-warnings=0 --no-error-on-unmatched-pattern --concurrency=$threads")
done
[ -n "$ESLINT_TARGETS" ] || skip eslint "no web/mobile/packages changes"
if [ "$API_CLIENT" -eq 1 ]; then
  STATIC+=(api-client api_client_drift)
else
  skip api-client "no backend/ or api-client changes"
fi
[ "$WEB" -eq 1 ] && STATIC+=(tsc-web "node scripts/typecheck.mjs web")
[ "$MOBILE" -eq 1 ] && STATIC+=(tsc-mobile "node scripts/typecheck.mjs mobile")
[ "$PACKAGES" -eq 1 ] && STATIC+=(tsc-packages "node scripts/typecheck.mjs packages")
[ "$JS" -eq 1 ] || skip tsc "no web/mobile/packages changes"
if [ ${#STATIC[@]} -gt 0 ] && ! run_jobs "${STATIC[@]}"; then
  if [[ "$FAILED_CHECK" == eslint-* ]] && grep -q -- "--prune-suppressions" "$LOGDIR/$FAILED_CHECK.log"; then
    echo "Stale ESLint suppressions. Fix: npx eslint ${FAILED_CHECK#eslint-} --prune-suppressions, then commit eslint-suppressions.json"
  fi
  echo "== $STAGE failed ($((SECONDS - STAGE_START))s)"
  case "$FAILED_CHECK" in tsc-*) STAGE=stage1 ;; *) STAGE=stage0 ;; esac
  echo "GATE_FAILED $STAGE $FAILED_CHECK"
  exit 1
fi
end_stage

# ---------------------------------------------------------------------------------------------
# Stage 2: test suites, in parallel with capped workers (RAM).
# ---------------------------------------------------------------------------------------------
begin_stage stage2 "test suites"
SUITES=()
if [ "$WEB" -eq 1 ]; then
  SUITES+=(web-tests "npm run -s tokens:css -w web && cd web && npx vitest run --bail=1 --maxWorkers=$VITEST_WORKERS")
else
  skip web-tests "no web/ or packages/ changes"
fi
if [ "$MOBILE" -eq 1 ]; then
  # mobile's own `test` script, with the concurrency flag placed before the test patterns (node
  # ignores options after them, so `npm test -- --test-concurrency=N` would not cap anything).
  MOBILE_TEST="$(node -p "require('./mobile/package.json').scripts.test.replace(/^node /, 'node --test-concurrency=$MOBILE_CONCURRENCY ')")"
  SUITES+=(mobile-tests "cd mobile && $MOBILE_TEST")
else
  skip mobile-tests "no mobile/ or packages/ changes"
fi
if [ ${#SUITES[@]} -gt 0 ]; then check "${SUITES[@]}"; fi
end_stage

rm -rf "$LOGDIR"
echo "GATE_GREEN ($((SECONDS - GATE_START))s)"
