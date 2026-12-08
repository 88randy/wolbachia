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

## Method
- Two documenting agents at a time (RAM limit). Each gets a fixed brief (kept outside git), its own couriers and its own pytest database (`wbf_a`, `wbf_b`).
- The lead integrates their files into README.md, gaps.md and SUMMARY.md, commits and pushes.

## Batches
| Batch | Flows | State |
|---|---|---|
| Pilot | FLD-05 | done |
| A1 | FLD-01, 02, 03, 04, 07, 10 | done (15bd80ec) |
| B1 | FLD-13, 14, 16, 17, 18, 23 | done (15bd80ec) |
| A2 | ACC-01, 03, 05; FLD-24; PEO-01, 02, 05 | done |
| B2 | SUP-01, 03, 04, 07; REL-01/02, 03, 04, 06 | done |
| A3 | INV-02, 05–10 | done |
| A4 | FLD-06, 08, 11, 12, 15, 20, 21 (P2) | done |
| A5 | INV-01, 03, 11; LAB-03, 04, 05, 11 (P2) | done |
| A6 | ACC-02, 07, 08, 09; PEO-03, 04; ADM-07 (P2) | done |
| B3 | LAB-01, 02; REG-01; ADM-01, 02, 06 | done |
| B4 | SUP-02, 05, 08, 09; GEO-01..04 (P2) | done |
| B5 | LAB-06, 07, 08; REL-05; FLT-01, 03; COM-01 (P2) | done |
| B6 | DSH-01, 02, 03; POR-01; REG-06; ADM-03 (P2) | done |
| A7 | REG-02, 03, 04, 05; ADM-04, 05; DSH-04 | done |
| B7 | ACC-06; FLD-09, 19, 22, 25; SUP-06 (P3) | done |
| A8 | INV-04; LAB-09, 10; FLT-02; POR-02 (P3) | done |

## Status
- [x] Step 0: tools verified (feature-dev:code-explorer, qa-my-app skills and agents, built-in browser).
- [x] Step 1: pilot flow (ovitrap-check.md)
- [x] Step 2: inventory + flow list (inventory.md, README.md: 103 flows)
- [x] Step 3: flow docs P1 / P2 / P3 (103 flows)
- [x] Step 4: gaps + drafts (gaps.md, drafts/; A8 flows appended when documented)
- [x] Deliverables: SUMMARY, README, gaps, drafts, integral-test-script, CLAUDE.md proposal (in SUMMARY)
- [x] Teardown (docker compose -p wbflows down -v, 2026-12-07)
