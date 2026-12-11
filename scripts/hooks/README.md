# scripts/hooks

Tooling that keeps formatting and lint-suppression drift away from the integration gate (issue 465)
and makes agents hand back a branch that already passes it (issue 466). The scripts are plain Node (no PowerShell/bash differences) and need `npm ci` at the repo root.

## format-file.mjs (Claude Code hook)

Wired in `.claude/settings.json` as a `PostToolUse` hook on `Edit|Write|MultiEdit`. Claude Code pipes
the hook JSON to stdin; the script takes `tool_input.file_path` and formats that one file:

| File | Action |
| --- | --- |
| any text file it knows (`.py .ts .tsx .js .mjs .json .md .css .yaml ...`) | CRLF -> LF first |
| `backend/**/*.py` | `uvx ruff@0.17.3 check --select I --fix`, then `uvx ruff@0.17.3 format`, both with `--config backend/pyproject.toml` (same pin and config as `.pre-commit-config.yaml`) |
| `.ts .tsx .js .jsx .mjs .cjs .json .md .css` | `prettier --write --ignore-unknown` from the checkout's `node_modules`, run from the repo root so `.prettierrc.json` and `.prettierignore` apply (`*.md` and `backend/` stay untouched by prettier) |

- Only the isort rule (`I`) is auto-fixed. Full `ruff check --fix` would delete an import the agent
  adds in one edit and uses in the next; the remaining lint stays with the pre-gate.
- Skipped: `node_modules/`, `packages/api-client/src/generated/`, `packages/api-client/openapi.yaml`,
  `design/`, `.claude/worktrees/` (as seen from another checkout), and anything outside the
  checkout that owns the file. The repo root is the nearest folder with `.git`, so edits inside an
  agent worktree are formatted with that worktree's config.
- It never blocks the edit: on any error (formatter missing, timeout, bad JSON) it prints one line
  `format-file hook: ...` to stderr and exits 0.
- Speed: prettier on a TSX file takes well under 2 s. `uvx` downloads ruff on its first run on a
  machine (several seconds); later runs use the uv cache.

Manual run (what the hook receives):

```powershell
'{"cwd":"C:/path/to/checkout","tool_input":{"file_path":"web/src/App.tsx"}}' | node scripts/hooks/format-file.mjs
```

The hook command uses `${CLAUDE_PROJECT_DIR}` (the folder where the session started), so a session
started in the main checkout runs the main checkout's copy of the script, even for worktree files.

## prune-suppressions.mjs (integration step)

```powershell
node scripts/hooks/prune-suppressions.mjs
```

Runs `eslint web packages mobile --prune-suppressions` from the repo root and prints whether
`eslint-suppressions.json` changed; if it did, commit it with the integration.

`eslint-suppressions.json` is a regenerated file: never hand-merge it. On a merge conflict, take
either side (`git checkout --theirs eslint-suppressions.json`), finish the merge, run this script
and commit the result. It only removes suppressions that no longer match an error; adding new ones
(`--suppress-all`) is a baseline decision tracked in issue 376, not part of integration.

## agent-stop-gate.mjs (Claude Code hook)

Wired in `.claude/settings.json` as a `Stop` and a `SubagentStop` hook (timeout 1200 s). An agent
cannot finish its task while its branch lacks the current `origin/develop` or the staged gate
(`scripts/gate`, #464) is red in its worktree.

| Case | Result |
| --- | --- |
| `AGENT_STOP_GATE=off` in Claude Code's environment (orchestrator kill switch) | exit 0, nothing runs |
| the hook's folder is not an agent worktree (main checkout, `.claude/worktrees/develop-int`, anything else) | exit 0, nothing runs |
| no commits ahead of `origin/develop` and a clean tree | exit 0 |
| the branch lacks commits of `origin/develop` (after `git fetch origin develop`) | exit 2: "merge origin/develop first" |
| same commit, same develop and a clean tree as the last green run | exit 0 (cached) |
| `scripts/gate/gate.sh` or `node_modules` missing | exit 0 with instructions (`npm ci`), never a loop |
| gate green (`gate.ps1` on Windows, `gate.sh` elsewhere, path-filtered against `origin/develop`) | exit 0, "pre-gate green on <develop sha>" |
| gate red or unfinished | exit 2: failing stage and check, last 40 lines of the gate output |
| 3 blocks in a row in the same session/subagent | exit 0: "gate still red after 3 attempts in <worktree>; report the blocker" |

- Agent worktree = the path contains `/.claude/worktrees/agent-`. A `Stop` event uses the hook's
  `cwd`. A `SubagentStop` runs in the parent session, whose `cwd` can be the main checkout; then the
  hook tries `<main checkout>/.claude/worktrees/agent-<agent_id>`, the folder Claude Code creates for
  an `isolation: "worktree"` subagent (observed naming, not documented).
- Exit 2 sends stderr to Claude as the reason to continue (documented for `Stop`). stdout gets one
  line on purpose: Claude Code treats exit 2 with blank stdout and "No such file" in stderr as a
  misplaced script. On exit 0 stdout is one JSON object with a `systemMessage` (shown to the user).
- Loop guard: blocks are counted per `session_id` + `agent_id` in `git rev-parse --git-path
  agent-stop-gate.json` (the worktree's own git dir, not tracked). `stop_hook_active: false` (a stop
  no hook caused) starts the count again. The full output of the last gate run is in
  `agent-stop-gate.log` next to it; the last green run (`head`, `develop`, seconds) is in the JSON.
- A hook bug never traps the agent: any exception exits 0 with `hook error: ...`.
- Hooks are read when a session starts: sessions started before this file reached their checkout do
  not run it. The command uses `$CLAUDE_PROJECT_DIR`, so the copy of the script in the session's
  project folder runs.

Kill switch (orchestrator, for example while integrating by hand): start Claude Code with
`AGENT_STOP_GATE=off` in its environment, or set it under `env` in `.claude/settings.local.json`.

Manual run (what the hook receives):

```powershell
'{"session_id":"t","cwd":"C:/path/.claude/worktrees/agent-x","hook_event_name":"Stop","stop_hook_active":false}' | node scripts/hooks/agent-stop-gate.mjs; $LASTEXITCODE
```

Tests of the decision logic: `node --test "scripts/hooks/test/*.test.mjs"`.
