---
id: 466
title: Agents pass the pre-gate before they stop (Stop hook)
status: Accepted (#466)
owner: PYROBYTE
issues: [466]
---
An agent hands back a branch that already contains the current `origin/develop` and passes the staged gate (#464) in its own worktree, so the orchestrator's gate passes on the first try and the expensive runs happen in parallel; the report carries `pre-gate green on <develop sha>`.
`scripts/hooks/agent-stop-gate.mjs` enforces it as a project `Stop` and `SubagentStop` hook, only in `.claude/worktrees/agent-*` (never the main checkout or `develop-int`) and only when the branch has commits or uncommitted changes: a branch behind `origin/develop` is blocked with "merge origin/develop first", a red gate with its stage, check and last lines (exit 2, stderr to the agent).
No endless loops: after 3 blocks in a row per session and subagent it lets the agent stop and report the blocker, a missing `node_modules` or gate script skips with instructions, a hook error never blocks, and `AGENT_STOP_GATE=off` turns it off for the orchestrator.
Build-phase rules that cut integration-only breakage: i18n keys are deprecated, not deleted, until hardening; shared test fixtures grow through their one factory with defaults; each brief lists the shared files an agent may touch. `django-linear-migrations` was not adopted here; the gate's static migration check (#464) already catches duplicate numbers and multiple leaves.
