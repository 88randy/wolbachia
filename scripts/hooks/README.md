# scripts/hooks

Tooling that keeps formatting and lint-suppression drift away from the integration gate (issue 465).
Both scripts are plain Node (no PowerShell/bash differences) and need `npm ci` at the repo root.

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
