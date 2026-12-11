# scripts/gate — staged fail-fast integration gate

Issue #464. The local gate the orchestrator runs before pushing to `develop`, and the pre-gate
agents run before reporting. It replaces the serial gate script that lived outside the repo.
Backend pytest, e2e and the APK are not part of it: they stay in milestone CI.

## Files

| File | What it does |
| --- | --- |
| `gate.sh` | Checks the working tree it lives in, stage by stage, and stops at the first failing stage. |
| `integrate.sh` | Brings `develop` into an agent branch, merges the branch into the integration worktree, runs `gate.sh` there and pushes `develop` only when green. |
| `gate.ps1`, `integrate.ps1` | Same, from PowerShell (they call Git Bash). |
| `check-migrations.mjs` | Static migration graph check (no database). |
| `resolve-docs-conflicts.mjs` | Keeps both sides of conflicted append-only doc tables during `integrate.sh`. |

## How to run

From PowerShell on Windows (the scripts call `C:\Program Files\Git\bin\bash.exe`; set
`$env:GATE_BASH` for another one):

```powershell
# Pre-gate in your own worktree (after `git fetch origin; git merge origin/develop`)
powershell -File scripts/gate/gate.ps1            # only what the branch touches
powershell -File scripts/gate/gate.ps1 --all      # everything

# Orchestrator: integrate one branch into develop
powershell -File scripts/gate/integrate.ps1 C:/path/to/agent-worktree develop-123-slug "Merge develop-123-slug: #123 title"
```

From Git Bash or Linux CI:

```bash
bash scripts/gate/gate.sh [--all] [--base <ref>]
bash scripts/gate/integrate.sh <agent-worktree> <branch> "<merge message>" [--no-push] [--all]
```

Needs `npm ci` at the root and `uv` on the PATH (ruff via `uvx ruff@0.17.3`, api-client export via
`uv run`). No database and no Docker.

## Stages

Each check writes its own log; a failing check prints its last 40 lines (Vitest: the `FAIL` and
assertion lines first) and the gate ends with `GATE_FAILED <stage> <check>`, exit 1. A green run
ends with `GATE_GREEN (<seconds>s)`, exit 0. Every check and stage prints its time.

| Stage | Checks | Runs when |
| --- | --- | --- |
| stage0, one by one | conflict markers (`<<<<<<<`/`>>>>>>>` at line start) | always (changed files; `--all`: every tracked file) |
| | `ruff format --check`, then `ruff check` (0.17.3, `--force-exclude`) | changed `backend/**/*.py` (`--all`: all of backend) |
| | migration graph: one leaf per app, no duplicate number, no missing same-app dependency | `backend/` changed |
| | `packages/i18n` tests (key shape, placeholders) | web, mobile or packages in scope |
| | `npm run docs:index:check` | only if that script exists in the root `package.json` (#463) |
| stage0+1, in parallel | stage0: ESLint per folder in scope, with bulk suppressions (web on 4 threads); stale suppressions print the exact `--prune-suppressions` command | web, mobile or packages in scope |
| | stage0: api-client drift: `npm run api:generate`, fails if `openapi.yaml` or `schema.ts` changed | `backend/` or `packages/api-client/` changed |
| | stage1: `tsc --noEmit` for web, mobile and packages | per folder in scope |
| stage2, in parallel | web Vitest (`--bail=1 --maxWorkers=75%`) and mobile `node --test` (concurrency = half the CPUs); the first failure stops the other suite | per folder in scope |

Why ESLint shares a group with tsc: ESLint on web uses typed linting and takes minutes, so
running it before tsc put both on the critical path. The fast checks still run first, one by one,
so a formatting or i18n error stops in seconds without starting ESLint, tsc or a suite. Inside a
parallel group the first failure stops the others, and the failure is reported under its own
stage (`GATE_FAILED stage0 eslint-web`, `GATE_FAILED stage1 tsc-mobile`).

A suite that exits 0 without its summary line (`# fail 0`, `Test Files … passed`) counts as
failed.

### Scope (path filter)

Files changed against the merge base with `--base` (default `origin/develop`), plus uncommitted
and untracked files:

| Changed path | Scope |
| --- | --- |
| `web/**` | web (ESLint, tsc, Vitest) and i18n tests |
| `mobile/**` | mobile (ESLint, tsc, node tests) and i18n tests |
| `packages/**` | everything JS: web, mobile and packages |
| `backend/**` | ruff, migrations, api-client drift |
| `backend/**` with `schema`, `openapi` or `spectacular` in the path | backend and everything JS |
| `docs/`, `design/`, `issues/`, `spikes/`, `.claude/`, `.github/`, `*.md` | stage 0 conflict markers (and docs index) only |
| anything else (root config, lockfiles, `scripts/`) | everything |

`--all` forces everything. A backend change whose regenerated client is unchanged does not run
the JS suites; if the client changes, the drift check fails until the regenerated files are
committed, and then `packages/` is in scope.

Tunables (environment): `GATE_RUFF` (default `uvx ruff@0.17.3`), `GATE_VITEST_WORKERS` (default
`75%`), `GATE_MOBILE_CONCURRENCY` (default half the CPUs), `GATE_ESLINT_WEB_THREADS` (default 4).

## integrate.sh

1. In the agent worktree (must have `<branch>` checked out): `git fetch`, `git merge origin/develop`.
   Conflicts only in `docs/*.md` are resolved by keeping both sides (`docs/decisions.md`: every
   `| N |` row, sorted, unique; other docs: incoming lines, then ours). If the root `package.json`
   has `docs:index` (#463), the generated indexes (`docs/<name>.md` with a `docs/<name>/_layout.md`)
   are then rebuilt from the merged fragments; if the branch had written lines into a generated
   file that no fragment produces, that file stays a conflict (they would be lost otherwise).
   Any other conflict: `MERGE_CONFLICT <paths>`, merge aborted, exit 2. Then the branch is pushed.
2. In the integration worktree (`$GATE_INT_WORKTREE`, default `<main checkout>/.claude/worktrees/develop-int`):
   hard reset, detach at `origin/develop`, `git merge --no-ff -m "<message>" <branch>` (the local
   branch ref, shared by all worktrees)
   (conflict: exit 2), then `gate.sh --base <that develop sha>`.
3. Green: push `HEAD:develop` if `origin/develop` did not move during the gate (`PUSHED …`, exit 0);
   if it moved: `NOT_PUSHED develop moved`, exit 1, rerun. `--no-push` pushes nothing (neither the
   branch in step 1 nor develop): a local dry run of the whole flow.
   Any failure resets the integration worktree to `origin/develop`, so it is always left clean.

## Windows notes

- Git Bash rewrites values that look like POSIX paths (`/api/v1`); both scripts export
  `MSYS_NO_PATHCONV=1` and `MSYS2_ARG_CONV_EXCL=*`.
- Stopping a parallel suite uses `taskkill /T` on the Windows process tree (Git Bash) or the job's
  process group (Linux).
- Windows PowerShell 5.1 drops embedded double quotes from native arguments: keep them out of the
  merge message.

## Timings

Measured 2026-12-10 on the orchestrator's Windows machine (16 logical CPUs, 31 GB RAM) while other
agents were running (CPU often at 90-100 %), so absolute numbers move by a minute or more between
runs. "Old" is the former gate's commands run one after another in the same worktree; "new" is
`gate.ps1 --all`. Each pair ran back to back on the same commit.

| Check | Old, serial | New |
| --- | --- | --- |
| ruff, migrations, i18n, docs index | 3 s | 9 s (stage0) |
| api-client drift | 15 s | 33 s ┐ |
| ESLint web / mobile / packages | 186 + 61 + 18 s | 135 / 113 / 37 s ├ one parallel group: 135 s |
| tsc web / mobile / packages | 75 + 18 s (packages not checked) | 127 / 39 / 22 s ┘ |
| mobile tests | 53 s | 241 s ┐ in parallel: 574 s |
| web Vitest | 485 s | 574 s ┘ |
| **Wall clock** | **914 s** | **718 s (−21 %)** |

An earlier pair on the previous develop commit: old 935 s, new 707 s (−24 %).

Everything before the suites went from 376 s to 144 s. Vitest is now about 80 % of a green run;
tuning it (pools, isolation) is outside issue 464.

Fast failure (a throwaway commit with a ruff format error, `gate.ps1 --base HEAD~1`):
`GATE_FAILED stage0 ruff-format` after 3.8 s wall clock. An i18n key-shape error:
`GATE_FAILED stage0 i18n-tests` after 4.8 s, before ESLint, tsc or any suite. Through
`integrate.ps1 … --no-push` (fetch, merge, integration worktree, gate, reset): 8.2 s.
