# Shared helpers for integrate.sh and queue.sh (issues 464, 467). Source it; it defines functions only.
# Every function runs git in the current directory.

# Paths still in conflict in the current merge.
gate_conflicts() { git diff --name-only --diff-filter=U; }

# True when the root package.json of the current checkout has the npm script $1.
gate_has_script() { node -e "process.exit(require('./package.json').scripts?.['$1'] ? 0 : 1)"; }

# During a conflicted merge (MERGE_HEAD set): when every conflict is in docs/*.md, resolve them.
# Append-only tables keep both sides (resolve-docs-conflicts.mjs); with a `docs:index` script
# (issue 463) the generated indexes (docs/<name>.md with a docs/<name>/_layout.md) are rebuilt from
# the merged fragments. A line HEAD wrote by hand into a generated file, with no fragment behind it,
# would vanish: that file goes back to conflicted. Other conflicts are left untouched.
# The caller checks gate_conflicts afterwards. $1 = directory of resolve-docs-conflicts.mjs.
gate_resolve_docs_conflicts() {
  local script_dir="$1" path doc lost mb
  local unresolved=() docs=()
  while IFS= read -r path; do
    case "$path" in
      docs/*.md) docs+=("$path") ;;
      *) unresolved+=("$path") ;;
    esac
  done < <(gate_conflicts)
  [ ${#unresolved[@]} -eq 0 ] && [ ${#docs[@]} -gt 0 ] || return 0
  node "$script_dir/resolve-docs-conflicts.mjs" "${docs[@]}" && git add -- "${docs[@]}"
  gate_has_script docs:index || return 0
  npm run -s docs:index && git add -- docs
  mb="$(git merge-base HEAD MERGE_HEAD)"
  for doc in "${docs[@]}"; do
    [ -f "${doc%.md}/_layout.md" ] || continue
    lost="$(comm -23 <(git show "HEAD:$doc" | sort -u) <({ git show "$mb:$doc" 2>/dev/null; cat "$doc"; } | sort -u))"
    if [ -n "$lost" ]; then
      echo "$doc: lines with no fragment behind them (move them to ${doc%.md}/):"
      echo "$lost"
      git checkout -q -m -- "$doc" # back to conflicted, so the caller reports it
    fi
  done
}
