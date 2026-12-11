#!/usr/bin/env bash
# Local merge queue for develop (issue 467). Docs: scripts/gate/README.md ("queue.sh").
#
#   bash scripts/gate/queue.sh <branch1> [<branch2> [<branch3>]] [--no-push] [--all]
#
# 1. Fetch, then check every branch against origin/develop and every pair of branches for
#    conflicts, before any gate run. git >= 2.38: `git merge-tree --write-tree` (no worktree);
#    older git: real merges in a throwaway worktree. Conflicts only in docs/*.md are not reported
#    (the candidate rebuilds them). Any other conflict: CONFLICTS <a> <b> <paths>, exit 2.
# 2. In the integration worktree ($GATE_INT_WORKTREE, default <main checkout>/.claude/worktrees/
#    develop-int) build a local candidate = origin/develop + each branch merged --no-ff in order
#    (docs indexes regenerated), and run the staged gate once on it.
# 3. Green: fast-forward develop to the candidate, only if origin/develop did not move meanwhile;
#    prints QUEUE_GREEN <sha>. Red: the branches are gated again one by one, each on top of the
#    ones already green, which land; prints QUEUE_SPLIT <failing branches>.
# --no-push pushes nothing (a full dry run). Never force-pushes, never touches master; the
# candidate branch and the probe worktree are deleted at the end.
# Exit 0 all landed, 1 gate failure / split / develop moved, 2 conflicts, 64 bad usage.
set -uo pipefail
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'

MIN_GIT="2.38.0" # first release with `git merge-tree --write-tree` and `--name-only` (RelNotes 2.38.0)
MAX_BRANCHES=3
MERGE=(git -c rerere.enabled=true -c rerere.autoUpdate=true merge -q --no-edit)

usage() { sed -n '2,20p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }
BRANCHES=()
PUSH=1
GATE_ARGS=()
while [ $# -gt 0 ]; do
  case "$1" in
    --no-push) PUSH=0 ;;
    --all) GATE_ARGS+=(--all) ;;
    -h | --help) usage; exit 0 ;;
    -*) echo "unknown option: $1" >&2; usage >&2; exit 64 ;;
    *) BRANCHES+=("$1") ;;
  esac
  shift
done
if [ ${#BRANCHES[@]} -lt 1 ] || [ ${#BRANCHES[@]} -gt $MAX_BRANCHES ]; then
  echo "queue takes 1 to $MAX_BRANCHES branches" >&2
  usage >&2
  exit 64
fi
[ "$(printf '%s\n' "${BRANCHES[@]}" | sort -u | wc -l)" -eq ${#BRANCHES[@]} ] || {
  echo "the same branch was given twice" >&2
  exit 64
}

winpath() { (cd "$1" && { pwd -W 2>/dev/null || pwd; }); }
SCRIPT_DIR="$(winpath "$(dirname "${BASH_SOURCE[0]}")")"
# shellcheck source=lib.sh
. "$SCRIPT_DIR/lib.sh"
COMMON="$(git -C "$SCRIPT_DIR" rev-parse --path-format=absolute --git-common-dir)"
MAIN="$(cd "$COMMON/.." && pwd)"
INT_WT="${GATE_INT_WORKTREE:-$MAIN/.claude/worktrees/develop-int}"
[ -d "$INT_WT" ] || { echo "no integration worktree $INT_WT (set GATE_INT_WORKTREE)"; exit 64; }
cd "$INT_WT" || exit 64
T0=$SECONDS
TMP="$(mktemp -d "${TMPDIR:-/tmp}/wolbachia-queue.XXXXXX")"
PROBE=""
CANDIDATE="queue-candidate-$$"
DEVELOP=""
FINAL=""

cleanup() {
  cd "$INT_WT" || return
  git merge --abort >/dev/null 2>&1
  if [ -n "$DEVELOP" ]; then git reset -q --hard && git checkout -q --detach "${FINAL:-$DEVELOP}"; fi
  git branch -q -D "$CANDIDATE" >/dev/null 2>&1
  [ -z "$PROBE" ] || git worktree remove --force "$PROBE" >/dev/null 2>&1
  rm -rf "$TMP"
}
trap cleanup EXIT

git fetch -q origin || { echo "git fetch failed"; exit 1; }
DEVELOP="$(git rev-parse origin/develop)"
# Branch tips are pinned now: a branch that moves during the run does not change this batch.
declare -A SHA
for b in "${BRANCHES[@]}"; do
  if sha="$(git rev-parse -q --verify "refs/heads/$b^{commit}")" ||
    sha="$(git rev-parse -q --verify "refs/remotes/origin/$b^{commit}")"; then
    SHA[$b]="$sha"
  else
    echo "branch not found (local or origin): $b"
    exit 64
  fi
done
echo "queue: ${BRANCHES[*]} onto develop $(git rev-parse --short "$DEVELOP")"

# --- 1. Conflict check --------------------------------------------------------------------------
version_at_least() { [ "$(printf '%s\n%s\n' "$2" "$1" | sort -V | head -n 1)" = "$2" ]; }
GIT_VERSION="$(git --version | awk '{print $3}')"
if version_at_least "${GIT_VERSION%%.windows*}" "$MIN_GIT"; then
  FAST=1
else
  FAST=0
  echo "git $GIT_VERSION: the fast conflict check needs git >= $MIN_GIT (merge-tree --write-tree); using a throwaway worktree"
fi
# rerere can only replay a recorded resolution in a real merge, which merge-tree does not do.
has_rerere_records() { compgen -G "$COMMON/rr-cache/*/postimage*" >/dev/null; }

# Prints the conflicted paths of merging $2 into $1 (nothing when clean). Returns 3 on error.
probe_fast() {
  local out rc
  out="$(git merge-tree --write-tree --name-only --no-messages "$1" "$2")"
  rc=$?
  case $rc in
    0) return 0 ;;
    # Exit 1 with no file listed is still a conflict (the docs warn against reading it as clean).
    1) out="$(tail -n +2 <<<"$out" | sed '/^$/d')" && echo "${out:-(conflict-without-file)}" ;;
    *) return 3 ;;
  esac
}
# The throwaway worktree is created once, in the main shell (probe runs in a subshell). It is a
# sparse checkout of the root files only (1 s instead of 10 s for a full checkout): merges still
# write the conflicted files. Sparse mode is set per command (-c) and in the worktree's own
# info/sparse-checkout, so no repository config changes.
PROBE_GIT=(git -c core.sparseCheckout=true -c core.sparseCheckoutCone=true)
ensure_probe() {
  local gitdir
  PROBE="$(winpath "$TMP")/probe"
  if git worktree add -q --no-checkout --detach "$PROBE" "$DEVELOP" >/dev/null 2>&1 &&
    gitdir="$(git -C "$PROBE" rev-parse --absolute-git-dir)" &&
    mkdir -p "$gitdir/info" && printf '/*\n!/*/\n' >"$gitdir/info/sparse-checkout" &&
    "${PROBE_GIT[@]}" -C "$PROBE" checkout -q --detach "$DEVELOP"; then
    return 0
  fi
  echo "could not create the probe worktree"
  exit 1
}
probe_worktree() {
  (
    cd "$PROBE" || exit 3
    "${PROBE_GIT[@]}" checkout -q --detach "$1" || exit 3
    "${PROBE_GIT[@]}" -c rerere.enabled=true -c rerere.autoUpdate=true merge -q --no-edit --no-commit --no-ff "$2" >/dev/null 2>&1
    gate_conflicts
    # Forget what this probe recorded, then leave no merge state behind.
    git -c rerere.enabled=true rerere clear >/dev/null 2>&1
    "${PROBE_GIT[@]}" merge --abort >/dev/null 2>&1
    "${PROBE_GIT[@]}" reset -q --hard
  )
}
probe() {
  if [ $FAST -eq 1 ]; then
    local paths
    paths="$(probe_fast "$1" "$2")" || return 3
    if [ -n "$(grep -v '^docs/[^/]*\.md$' <<<"$paths" | sed '/^$/d')" ] && has_rerere_records; then
      probe_worktree "$1" "$2"
    else
      printf '%s' "$paths"
    fi
  else
    probe_worktree "$1" "$2"
  fi
}

PAIRS=()
for ((i = 0; i < ${#BRANCHES[@]}; i++)); do PAIRS+=("origin/develop ${BRANCHES[i]}"); done
for ((i = 0; i < ${#BRANCHES[@]}; i++)); do
  for ((j = i + 1; j < ${#BRANCHES[@]}; j++)); do PAIRS+=("${BRANCHES[i]} ${BRANCHES[j]}"); done
done
T_CHECK=$SECONDS
if [ $FAST -eq 0 ] || has_rerere_records; then ensure_probe; fi
CONFLICTED=0
for pair in "${PAIRS[@]}"; do
  read -r a b <<<"$pair"
  ra="${SHA[$a]:-$DEVELOP}"
  if ! paths="$(probe "$ra" "${SHA[$b]}")"; then
    echo "conflict check failed for $a $b"
    exit 1
  fi
  [ -n "$paths" ] || continue
  real="$(grep -v '^docs/[^/]*\.md$' <<<"$paths" | sed '/^$/d' | tr '\n' ' ')"
  if [ -n "$real" ]; then
    echo "CONFLICTS $a $b ${real% }"
    CONFLICTED=1
  else
    echo "docs-only conflicts $a $b: $(tr '\n' ' ' <<<"$paths")(rebuilt on the candidate)"
  fi
done
echo "conflict check: ${#PAIRS[@]} pairs in $((SECONDS - T_CHECK))s ($([ $FAST -eq 1 ] && echo merge-tree || echo throwaway worktree))"
[ $CONFLICTED -eq 0 ] || { echo "no gate run; resolve the conflicts in the branch worktrees"; exit 2; }

# --- 2. Candidate and gate ----------------------------------------------------------------------
# Detaches the integration worktree at $1 and merges the branches $2... in order. Returns 2 (and
# prints CONFLICTS) on a conflict that the docs resolver cannot settle.
build() {
  local base="$1" b
  shift
  git merge --abort >/dev/null 2>&1
  git reset -q --hard && git checkout -q --detach "$base" || return 1
  for b in "$@"; do
    if ! "${MERGE[@]}" --no-ff -m "Merge $b into develop (merge queue)" "${SHA[$b]}" >/dev/null 2>&1; then
      gate_resolve_docs_conflicts "$SCRIPT_DIR"
      if [ -n "$(gate_conflicts)" ]; then
        echo "CONFLICTS candidate $b $(gate_conflicts | tr '\n' ' ')"
        git merge --abort
        return 2
      fi
      git commit -q --no-edit || return 1
      echo "merge of $b: conflicts resolved by a recorded rerere resolution or the docs rebuild"
    fi
  done
  if gate_has_script docs:index; then
    npm run -s docs:index >/dev/null || return 1
    if [ -n "$(git status --porcelain -- docs)" ]; then
      git add -- docs && git commit -q -m "chore(repo): regenerate docs indexes (merge queue)" || return 1
    fi
  fi
}
gate() {
  if [ ! -f scripts/gate/gate.sh ]; then
    echo "GATE_FAILED setup gate-missing"
    return 1
  fi
  bash scripts/gate/gate.sh --base "$1" "${GATE_ARGS[@]}"
}
# Pushes HEAD to develop as a fast-forward, only if origin/develop is still $1.
land() {
  [ $PUSH -eq 1 ] || { echo "NOT_PUSHED --no-push ($(git rev-parse --short HEAD) is ready)"; return 0; }
  git fetch -q origin
  if [ "$(git rev-parse origin/develop)" != "$1" ]; then
    echo "NOT_PUSHED develop moved during the queue ($(git rev-parse --short origin/develop)); rerun the queue"
    return 1
  fi
  git push -q origin HEAD:develop || { echo "NOT_PUSHED push failed"; return 1; }
  FINAL="$(git rev-parse HEAD)"
  echo "PUSHED $(git log --oneline -1)"
}

build "$DEVELOP" "${BRANCHES[@]}"
RC=$?
[ $RC -eq 0 ] || exit $RC
git branch -q -f "$CANDIDATE" HEAD
echo "candidate $CANDIDATE: $(git log --oneline -1)"
if gate "$DEVELOP"; then
  land "$DEVELOP" || exit 1
  echo "QUEUE_GREEN $(git rev-parse HEAD) (1 gate run, ${#BRANCHES[@]} branches, $((SECONDS - T0))s)"
  exit 0
fi
if [ ${#BRANCHES[@]} -eq 1 ]; then
  echo "QUEUE_SPLIT ${BRANCHES[0]} (1 gate run, $((SECONDS - T0))s; develop untouched)"
  exit 1
fi

# --- 3. Split: gate each branch on top of the ones already green --------------------------------
echo "candidate failed; gating the branches one by one"
TIP="$DEVELOP"
RUNS=1
FAILED=()
for b in "${BRANCHES[@]}"; do
  echo "--- $b on $(git rev-parse --short "$TIP")"
  RUNS=$((RUNS + 1))
  if build "$TIP" "$b" && gate "$TIP"; then
    land "$TIP" || exit 1
    TIP="$(git rev-parse HEAD)"
    echo "LANDED $b $(git rev-parse --short HEAD)"
  else
    FAILED+=("$b")
  fi
done
if [ ${#FAILED[@]} -eq 0 ]; then
  # Every branch passed on its own turn: the first candidate run failed for another reason (flaky).
  echo "QUEUE_GREEN $TIP (all branches passed one by one after a failed candidate run; $RUNS gate runs, $((SECONDS - T0))s)"
  exit 0
fi
echo "QUEUE_SPLIT ${FAILED[*]} ($RUNS gate runs, $((SECONDS - T0))s)"
exit 1
