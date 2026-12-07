# SUP-03: quadrant assignment to couriers (W25), reaching the phone

- **Roles:** supervisor (W25 `/quadrants/assignments`, `schedule.read` + `schedule.manage`); couriers receive the change on the phone (bootstrap `assignments[]`, sync `changes.assignments`). `docs/web-screens.md:61` also lists the coordinator, who has no `schedule.*` grant (SUP-03-G2).
- **Goal:** the supervisor sees couriers as columns and quadrants as cards with load against the daily target, moves a quadrant to another courier (drag or "Move to…" with the keyboard), and the phones of both couriers learn it.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path (A1–A10, B1–B7) with W25 Vitest green. The phone receives the quadrant change as a delta; P9/P10 rendering is NOT VERIFIED on the device. Moving a quadrant does not move its pending tasks (SUP-03-G1), by design in the backend.

## Diagram

```mermaid
sequenceDiagram
  actor S as Supervisor (W25)
  participant API as API
  participant P5 as Phone courier-5
  participant P6 as Phone courier-6
  S->>API: GET /quadrant-assignments/?page_size=200&ordering=code (+ courier/center/code)
  S->>API: PUT /quadrant-assignments/ {quadrant_id, courier_id, expected_revision}
  API->>API: AssignmentVersion rev+1, ScheduleRevision+1, courier feed rows
  P5->>API: POST /field/sync/ {cursor} -> changes.assignments remove quadrant_assignment
  P6->>API: POST /field/sync/ {cursor} -> changes.assignments upsert quadrant_assignment
  Note over API: existing tasks keep their owner; W26 reassign moves them (SUP-04)
  S->>API: GET /quadrant-assignments/history/?quadrant= (card quick view)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W25 board | open; filters and order in the URL | `GET /quadrant-assignments/?page_size=200&ordering=code` (`scheduling-queries.ts:68-78`), `?courier=`, `?ordering=-load` | 8 quadrants with `courier, revision, load, target 40, blockers` | move | COMPLETO-RECORRIDO (A1, A1b, A1c) + Vitest `w25.test.tsx` "assignment URL filters, order and page reach the server…" |
| 2 | W25 card → "Move to…" | choose destination courier, confirm | `PUT /quadrant-assignments/` (`use-scheduling-writes.ts:105-108`) | 200 `{revision 2, schedule_revision 35}` | phones | COMPLETO-RECORRIDO (A4) + Vitest "keyboard move asks for a destination before sending the assignment revision" |
| 3 | W25 | stale revision (another supervisor moved it) | same | 409 `stale_revision`; the UI shows the coded failure | refresh | COMPLETO-RECORRIDO (A3) |
| 4 | phones | pull deltas with the cursor | `POST /field/sync/ {events: [], cursor}` | losing courier: `remove quadrant_assignment`; gaining courier: `upsert quadrant_assignment` | P9 | COMPLETO-RECORRIDO (B6); COMPLETO-AUTO `test_scheduling_b_12.py::test_reassignment_delivers_remove_and_upsert_with_contiguous_sequences` |
| 5 | phones (fresh start) | bootstrap | `GET /field/bootstrap/` | gaining courier lists the quadrant, but 0 new tasks; the 12 Q-MER-07 tasks of this week stay with the previous courier | W26 | COMPLETO-RECORRIDO (A2, B1, B3); SUP-03-G1 |
| 6 | W25 card quick view (`?peek=Q-MER-07`) | read who moved it | `GET /quadrant-assignments/history/?quadrant=` (`assignment-history-query.ts:19`) | from → to, author, revision, `valid_from` | — | COMPLETO-RECORRIDO (B4) + Vitest "the card's quick view pages the quadrant's assignment history" |
| 7 | W25 | move it back | `PUT /quadrant-assignments/` | rev 3; deltas inverted | — | COMPLETO-RECORRIDO (B5, B6) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `sup03.py`, `sup03b.py` (scratchpad `replay/b2`). Supervisor `demo-supervisor-2`; couriers `demo-courier-5` (Q-MER-06, Q-MER-07) and `demo-courier-6` (Q-MER-08).

- **A0:** bootstraps: courier-5 has 2 quadrant assignments and 28 tasks; courier-6 has 1 and 12. Items carry only `id, kind, quadrant_id, courier, revision`.
- **A1:** list 200, count 8; Q-MER-07 rev 1, load 28, target 40. `?courier=<courier-5>` → Q-MER-06, Q-MER-07. `ordering=-load` works.
- **A2:** `GET /schedule/?week=2026-12-07&quadrant=<Q-MER-07>` → 12 tasks, all owned by courier-5.
- **A3:** PUT with `expected_revision 0` → 409 `stale_revision`. `demo-coordinator` GET → 403. `demo-entomologist` PUT → 403. PUT to a non-courier user → 404.
- **A4:** PUT Q-MER-07 → courier-6 → 200, assignment rev 2, schedule revision 35.
- **A5:** a sync without a cursor returns no changes (the phone always sends its cursor).
- **B1–B3:** after the move, fresh bootstraps: courier-6 has 2 quadrants but still 12 tasks; courier-5 has 1 quadrant and still 28 tasks. W25 shows Q-MER-07 with load 12 (courier-6's courier-wide load). The 12 tasks stay with courier-5.
- **B4:** history → 2 rows: rev 2 (courier-5 → courier-6, author supervisor-2), rev 1 (seed).
- **B5–B6:** PUT back → rev 3. Deltas with the cursors taken before the move: courier-5 `upsert quadrant_assignment`, courier-6 `remove quadrant_assignment`.
- **Notices:** no notification tells either courier that a quadrant was given or taken (B8: courier-6's notifications list has none).
- **Data left changed:** none (Q-MER-07 is back with courier-5, assignment revision 3, schedule revision 36).

## Lists, states and validations
- **W25:** one request of up to 200 quadrants; filters `courier`, `quadrant`, `center`, `code`; ordering `code|-code|load|-load` (`backend/scheduling/serializers.py:106-111`). Load is the courier-wide current-week load (not the quadrant's points); target is the organization daily target. Read-only `/me` hides drag and Move (Vitest "read-only assignment cards hide movement controls"); unknown blockers block the move with a next step (Vitest "unknown state blockers…").
- **Validation:** `expected_revision` mandatory; only couriers of the scope are valid destinations (others 404); `courier_id: null` unassigns.
- **No delete or void:** corrections append a new version (`docs/web-w25-w27.md` "Contract boundaries").

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two supervisors move the same quadrant | the second gets 409 `stale_revision` | A3; `test_scheduling_b_12.py::test_assignment_at_retains_capture_time_owner_and_rejects_stale_revision` |
| Courier busy syncing | 429, retryable, nothing written | `test_scheduling_b_12.py::test_busy_affected_courier_returns_retryable_429_without_partial_writes` |
| Active center changes with an Undo pending | the Undo cannot write | Vitest "a retained Undo cannot write after changing the active center" |
| Phone offline | the delta waits on the server feed; the phone gets it at the next sync | `test_scheduling_b_12.py::test_bootstrap_assignments_contains_only_own_in_scope_planning_rows`; phone NOT VERIFIED |
| Foreign center or organization | opaque 404 | `test_scheduling_b_12.py::test_endpoint_default_deny_and_foreign_org_center_quadrant_isolation` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/scheduling/w25.test.tsx` (6), `scheduling-routes.test.ts` | `cd web && npx vitest run src/operations/reviews src/scheduling src/incidents src/releases` | 28 files, 144/144 pass (shared run) |
| Backend | `test_scheduling_b_12.py` (31), `test_scheduling_center_history_419.py` (7) | pytest in `wbflows-api-1`, DB `wbf_b` | 229/229 pass (shared run) |
| Mobile | `capture-assignment-refresh.test.ts`, `day-plan.test.ts`, `m-06.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 63/63 pass |

## Gaps found in this flow
- **SUP-03-G1:** moving a quadrant in W25 does not move its pending tasks; they stay with the previous courier until someone reassigns them in W26 (B3; `test_scheduling_b_12.py::test_assignment_change_revokes_quadrant_without_moving_existing_tasks`). The new courier sees the quadrant with no work, and W25 does not warn about it (`docs/web-w25-w27.md` "Design differences" lists it). Blocks integral test: no (the script can reassign in W26). Production: yes, risk of unvisited points. Destination: owner question; if "move tasks too" is decided, new issue.
- **SUP-03-G2:** `docs/web-screens.md:61` gives W25 to SUP and COO, but the coordinator profile has no `schedule.read` / `schedule.manage` (`backend/organizations/defaults.py:256-275`); A3 → 403. Blocks: no / depends on the owner. Destination: owner question, then #431 checklist (roles matrix).
- **SUP-03-G3:** in the seed every courier's scope is organization-wide: courier-4 (Q-MER-05) gets other quadrants' ovitraps in bootstrap and can send checks there (SUP-01 Q1). The quadrant assignment orders work but does not limit capture. Blocks: no / owner decision. Destination: owner question (same theme as FLD-03 D3).
- **SUP-03-G4:** no notice tells a courier that a quadrant was assigned or removed. Blocks: no / no. Destination: backlog.
- **Phone (NO VERIFICADO, #431):** P9/P10 after a quadrant move on the S24.

## Questions for the owner
1. When a supervisor moves a quadrant, should its pending tasks of the week move with it?
2. Should the coordinator see and change W25/W26 (today only the supervisor and the admin can)?
3. Should a courier be able to capture outside the assigned quadrants (today: anywhere in the organization)?
