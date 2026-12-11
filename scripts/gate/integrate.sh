#!/usr/bin/env bash
# Integrates one agent branch into develop through the staged gate (issue 464).
# Docs: scripts/gate/README.md.
#
#   bash scripts/gate/integrate.sh <agent-worktree> <branch> "<merge message>" [--no-push] [--all]
#
# 1. In <agent-worktree>: fetch, merge origin/develop into <branch> (append-only docs tables keep
#    both sides; with a `docs:index` script the generated docs are rebuilt instead), push <branch>.
# 2. In the integration worktree ($GATE_INT_WORKTREE, default <main checkout>/.claude/worktrees/
#    develop-int): reset to origin/develop, merge <branch> --no-ff, run the gate there.
# 3. Green: push HEAD to develop, only if develop did not move meanwhile. --no-push pushes
#    nothing (neither the branch nor develop): a dry run of the whole flow.
#    Otherwise the integration worktree is reset to origin/develop.
# Prints MERGE_CONFLICT <paths> | GATE_FAILED <stage> <check> | GATE_GREEN, then PUSHED/NOT_PUSHED.
# Exit 0 green, 1 check failure (or develop moved), 2 merge conflict, 64 bad usage.
set -uo pipefail
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'

usage() { sed -n '2,16p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }
POSITIONAL=()
PUSH=1
GATE_ARGS=()
while [ $# -gt 0 ]; do
  case "$1" in
    --no-push) PUSH=0 ;;
    --all) GATE_ARGS+=(--all) ;;
    -h | --help) usage; exit 0 ;;
    *) POSITIONAL+=("$1") ;;
  esac
  shift
done
[ ${#POSITIONAL[@]} -eq 3 ] || { usage >&2; exit 64; }
AGENT_WT="${POSITIONAL[0]}"
BRANCH="${POSITIONAL[1]}"
MSG="${POSITIONAL[2]}"
# Windows-style path under Git Bash (`pwd -W`): git.exe gets it as is (path conversion is off).
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && { pwd -W 2>/dev/null || pwd; })"
# The main checkout is the parent of the shared .git directory, also when run from a worktree.
MAIN="$(cd "$(git -C "$SCRIPT_DIR" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)"
INT_WT="${GATE_INT_WORKTREE:-$MAIN/.claude/worktrees/develop-int}"
T0=$SECONDS

conflicts() { git diff --name-only --diff-filter=U; }
has_script() { node -e "process.exit(require('./package.json').scripts?.['$1'] ? 0 : 1)"; }

# --- 1. Bring develop into the branch ----------------------------------------------------------
cd "$AGENT_WT" || { echo "no worktree $AGENT_WT"; exit 64; }
[ "$(git rev-parse --abbrev-ref HEAD)" = "$BRANCH" ] || {
  echo "$AGENT_WT is on $(git rev-parse --abbrev-ref HEAD), not $BRANCH"
  exit 64
}
git fetch -q origin || exit 1
if ! git merge -q --no-edit origin/develop >/dev/null 2>&1; then
  UNRESOLVED=()
  DOCS=()
  while IFS= read -r path; do
    case "$path" in
      docs/*.md) DOCS+=("$path") ;;
      *) UNRESOLVED+=("$path") ;;
    esac
  done < <(conflicts)
  if [ ${#UNRESOLVED[@]} -eq 0 ] && [ ${#DOCS[@]} -gt 0 ]; then
    node "$SCRIPT_DIR/resolve-docs-conflicts.mjs" "${DOCS[@]}" && git add -- "${DOCS[@]}"
    if has_script docs:index; then
      # Generated indexes (issue 463: docs/<name>.md built from docs/<name>/*.md) are rebuilt
      # from the merged fragments. A row the branch wrote by hand into a generated file, with no
      # fragment behind it, would vanish: that stays a conflict for the agent to fix.
      npm run -s docs:index && git add -- docs
      MB="$(git merge-base HEAD MERGE_HEAD)"
      for doc in "${DOCS[@]}"; do
        [ -f "${doc%.md}/_layout.md" ] || continue
        lost="$(comm -23 <(git show "HEAD:$doc" | sort -u) <({ git show "$MB:$doc" 2>/dev/null; cat "$doc"; } | sort -u))"
        if [ -n "$lost" ]; then
          echo "$doc: branch lines with no fragment behind them (move them to ${doc%.md}/):"
          echo "$lost"
          git checkout -q -m -- "$doc" # back to conflicted, so it is reported below
        fi
      done
    fi
  fi
  if [ -n "$(conflicts)" ]; then
    echo "MERGE_CONFLICT $(conflicts | tr '\n' ' ')(merging origin/develop into $BRANCH)"
    git merge --abort
    exit 2
  fi
  git commit -q --no-edit || exit 1
fi
if [ $PUSH -eq 1 ]; then git push -q origin "HEAD:$BRANCH" || { echo "could not push $BRANCH"; exit 1; }; fi
echo "branch $BRANCH at $(git log --oneline -1)"

# --- 2. Merge into develop in the integration worktree and gate it -----------------------------
cd "$INT_WT" || { echo "no integration worktree $INT_WT (set GATE_INT_WORKTREE)"; exit 64; }
reset_int() { git merge --abort >/dev/null 2>&1; git reset -q --hard "$DEVELOP"; }
git fetch -q origin || exit 1
DEVELOP="$(git rev-parse origin/develop)"
git reset -q --hard && git checkout -q --detach "$DEVELOP" || exit 1
if ! git merge -q --no-ff -m "$MSG" "refs/heads/$BRANCH" >/dev/null 2>&1; then
  echo "MERGE_CONFLICT $(conflicts | tr '\n' ' ')(merging $BRANCH into develop)"
  reset_int
  exit 2
fi
echo "merged: $(git log --oneline -1)"
if [ ! -f scripts/gate/gate.sh ]; then
  echo "scripts/gate/gate.sh is missing from the merged tree"
  echo "GATE_FAILED setup gate-missing"
  reset_int
  exit 1
fi
bash scripts/gate/gate.sh --base "$DEVELOP" "${GATE_ARGS[@]}"
RC=$?
if [ $RC -ne 0 ]; then
  reset_int
  echo "integration took $((SECONDS - T0))s; develop untouched"
  exit 1
fi

# --- 3. Push develop -----------------------------------------------------------------------------
if [ $PUSH -eq 0 ]; then
  echo "NOT_PUSHED --no-push ($(git rev-parse --short HEAD) is ready); integration took $((SECONDS - T0))s"
  exit 0
fi
git fetch -q origin
if [ "$(git rev-parse origin/develop)" != "$DEVELOP" ]; then
  echo "NOT_PUSHED develop moved during the gate; rerun"
  reset_int
  exit 1
fi
git push -q origin HEAD:develop || { echo "NOT_PUSHED push failed"; reset_int; exit 1; }
echo "PUSHED $(git log --oneline -1); integration took $((SECONDS - T0))s"
