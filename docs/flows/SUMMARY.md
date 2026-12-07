# Flows map: summary

Status as of 2026-12-07, base master 4c6456d0. This page is in progress; the final version replaces it.

## Pilot: courier checks an ovitrap, the office sees it
Detail: [ovitrap-check.md](ovitrap-check.md).

- **Result:** works end to end on the server and the web. I replayed the phone's own batch (login with `device_id`, bootstrap, `shift.open`, `ovitrap.check`) against the isolated API.
  - The check came back `in_review` (`ovitrap_speed_anomaly`, caused by the seed's capture history).
  - The supervisor accepted it in W30 (201; a stale second accept gives 409).
  - W4 then showed the check ("has eggs: Yes") and its bag in the browser.
- **Automated evidence:**
  - mobile: 71/71 node tests;
  - web: 35/35 Vitest (point page and review queue);
  - backend: pytest for sync, ovitraps and reviews (result in the table of the flow file).
- **Not verified:** the phone screens themselves (P11 scanner, P14 check) on a real device. They go to the #431 script.
- **Tools:**
  - `feature-dev:code-explorer` gave a usable layer inventory, with file:line, in one pass.
  - `qa-my-app:verify` did not work here: it requires `/qa-my-app:init`, which writes `QA-tests/` and `.claude/agents/` into the repo, and this task may only write `docs/flows/`. I replaced it with the built-in browser plus the API replay scripts.

## Decisions taken without the owner
1. **qa-my-app replaced by the built-in browser and API replay.** Reason: its init writes outside `docs/flows/`. Conservative option: do not add files to the repo.
2. **Demo user passwords were rotated in the isolated DB** to new random values kept outside git. Reason: never reuse the owner's demo passwords. The `seed_demo` credentials file in the worktree was never opened.
3. **Mobile tests run with `node --test`** (what `mobile/package.json` runs), not Jest as the CLAUDE.md lessons say. That lesson needs an update (proposal at the end).

## Questions for the owner
1. **Correcting an accepted reading from the web:** today only the phone (`record.void`) or a reviewer void on a review item can correct it. Should a supervisor have a "Void reading" action on W4? (Default: no; correction stays with the courier.)
