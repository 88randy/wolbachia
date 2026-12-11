---
id: 467
title: Local merge queue for develop
status: Accepted (#467)
owner: PYROBYTE
issues: [467]
---
Ready branches reach `develop` through `scripts/gate/queue.(sh|ps1)` (#467), a local merge queue, because GitHub's hosted merge queue needs an organization-owned repository: up to 3 branches per run, a conflict check of every branch against `origin/develop` and of every pair before any gate run (`CONFLICTS <a> <b> <paths>`), one staged gate run (#464) on a local candidate (develop + each branch merged `--no-ff`, docs indexes rebuilt), and a fast-forward push only if develop did not move (`QUEUE_GREEN <sha>`).
On red, the branches are gated one by one on top of the ones already green, which land, and the queue names the rest (`QUEUE_SPLIT <branches>`).
The conflict check uses `git merge-tree --write-tree --name-only` from git 2.38.0 (release notes 2.38.0; the 2.37 manual has no `--write-tree`); older git falls back to `--no-commit` merges in a throwaway sparse worktree.
rerere is enabled per command (`git -c rerere.enabled=true -c rerere.autoUpdate=true`), never in the git config; a wrong replay is caught by the gate and dropped with `git rerere forget <path>`.
Never force-pushes, never touches `master`; the candidate branch and the probe worktree are deleted after each run.
