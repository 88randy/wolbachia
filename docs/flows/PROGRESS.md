# Flows map: working log

Resume point for the self-paced loop that builds `docs/flows/`. Branch `docs/flows-map` (from origin/master 4c6456d0).

## Owner answers (2026-12-07)
- Mobile steps: run the existing Jest suites and replay the phone's sync batches against the isolated API. Screen-only steps stay NOT VERIFIED for #431.
- Data: the repo demo seed (`seed_demo`) plus test users with new passwords (kept outside git).
- Flow list: update the 100 flows of the 2026-12-01 audit; add missing ones, mark obsolete ones.
- Depth: every flow documented in depth (P1, P2 and P3).

## Isolated stack
- Compose project `wbflows`, `compose.yaml` only (no owner override).
- Ports: Postgres 55560, Redis 56390, API 8100, web 5180.
- Never touch project `wolbachia`, DB `aedesvision_demo`, ports 5432/8000/5173.
- Teardown when done: `docker compose -p wbflows down -v`.

## Status
- [x] Step 0: tools verified (feature-dev:code-explorer, qa-my-app skills and agents, built-in browser).
- [x] Step 1: pilot flow (ovitrap-check.md)
- [x] Step 2: inventory + flow list (inventory.md, README.md: 103 flows)
- [ ] Step 3: flow docs P1 / P2 / P3
- [ ] Step 4: gaps + drafts
- [ ] Deliverables: SUMMARY, README, integral-test-script, CLAUDE.md proposal
- [ ] Teardown
