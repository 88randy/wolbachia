# SUP-04: weekly schedule and reassignment (W26), reaching the phone

- **Roles:** supervisor (W26 `/quadrants/schedule`, `schedule.read` + `schedule.manage`); couriers receive tasks on the phone. Coordinator: no access (SUP-03-G2).
- **Goal:** the supervisor generates a week of check / place / remove / release tasks per courier ("Armar la semana"), reviews them per day and per courier with the load against the target, and reassigns pending tasks. Phones get the tasks in bootstrap and the reassignment as a delta.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path (W1–W10) with W26 Vitest green. The day plan on the phone is documented in [fld-03-day-plan.md](fld-03-day-plan.md) (P9/P10 COMPLETO-AUTO, NOT VERIFIED on the device); this file does not repeat it.

## Diagram

```mermaid
sequenceDiagram
  actor S as Supervisor (W26)
  participant API as API
  participant P5 as Phone courier-5
  participant P6 as Phone courier-6
  S->>API: POST /schedule/generate/ {week}
  API->>API: tasks per assigned quadrant (risk, revisit rules), ScheduleRevision+1, courier feeds
  S->>API: GET /schedule/?week=&page_size=25 (+day, courier, quadrant, code, center); 7 x page_size=1 for week loads
  S->>API: POST /schedule/reassign-pending/ {task_ids[], courier, expected_revision}
  P5->>API: sync {cursor} -> changes.assignments remove task (x3)
  P6->>API: sync {cursor} -> changes.assignments upsert task (x3)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W26 week | open the week | `GET /schedule/?week=…&page_size=25` (`scheduling-queries.ts:42-66`); week loads one day at a time (`:230-259`) | 123 tasks, `revision`, `load[]` per courier, `target 40` | generate | COMPLETO-RECORRIDO (W1) + Vitest `w26.test.tsx` "W26 opens the required route and keeps task paging and filters on the server" |
| 2 | W26 "Armar la semana" | generate a future week | `POST /schedule/generate/ {week}` (`use-scheduling-writes.ts:74-77`) | 200 `{created: 121, revision: 37}`; again → `{created: 0}` | phones | COMPLETO-RECORRIDO (W3, W3b) |
| 3 | phone | bootstrap | `GET /field/bootstrap/` | courier-6 receives the 12 tasks of the generated week ahead of time | P9 | COMPLETO-RECORRIDO (W5); `test_scheduling_b_12.py::test_bootstrap_includes_future_tasks_before_cursor_covers_them` |
| 4 | W26 day + courier | pick tomorrow and courier-5 | `GET /schedule/?week=&day=&courier=&page_size=…` | 3 pending tasks | reassign | COMPLETO-RECORRIDO (W6) |
| 5 | W26 "Reassign pending" | move 3 tasks at once to courier-6 | `POST /schedule/reassign-pending/` (`use-scheduling-writes.ts:46-48`) | 200 revision 38, owner revision 2 for each | phones | COMPLETO-RECORRIDO (W7) |
| 6 | phones | pull deltas | `POST /field/sync/ {cursor}` | courier-5: 3 × `remove task`; courier-6: 3 × `upsert task` | P9 | COMPLETO-RECORRIDO (W8) |
| 7 | W26 | retry with the old revision | same | 409 `stale_revision`; UI refreshes owners and asks for an explicit retry | — | COMPLETO-RECORRIDO (W10) + Vitest "W26 refreshes current ownership on 409…" |
| 8 | W26 | restore | same, current revision | 200 revision 39, owner revision 3 | — | COMPLETO-RECORRIDO (W10b) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `sup04.py` (scratchpad `replay/b2`). Supervisor `demo-supervisor-2`; couriers `demo-courier-5`, `demo-courier-6`.

- **W1:** week 2026-12-07 → count 123, revision 36, target 40, loads for 6 couriers. Row fields: `code, action, date, courier, category, source, protocol, is_completed, blockers, load, origin, point, quadrant_id, center_id, revision`.
- **W2:** week 2026-12-21 had 0 tasks. `demo-coordinator` GET and generate → 403.
- **W3:** generate → `created 121, revision 37`; repeat → `created 0` (idempotent, no duplicate courier changes).
- **W4:** the generated week has only `check` and `place` tasks and no risk category (no risk import for that week). `generate` with a mid-week date (`2026-12-09`) → 200 `created 0`: the date is normalized to its epi week, not rejected.
- **W5:** courier-6 bootstrap includes 12 tasks dated in the generated week.
- **W6–W8:** courier-5 had 3 pending tasks on 2026-12-08; bulk reassign → 200; deltas: courier-5 three `remove task`, courier-6 three `upsert task`.
- **W9:** courier-5 had no completed task this week, so the completed-task refusal was not replayed; it is covered by `test_scheduling_b_12.py::test_completed_tasks_abort_entire_reassignment_and_unassigned_tasks_are_explicit` and Vitest "W26 explains why completed tasks cannot be reassigned".
- **W10:** restore with the old revision → 409 `stale_revision`; with the current one → 200.
- A release task is also reassigned in W26 in [rel-04-plan-release.md](rel-04-plan-release.md) (M3): that change invalidates the phone cursor and the phone recovers by bootstrap.
- **Data left changed:** week 2026-12-21 is generated (121 tasks, schedule revision 37) for every courier; the three 2026-12-08 tasks are back with courier-5 (owner revision 3).

## Lists, states and validations
- **W26:** server paging 25; filters `week` (required), `day`, `courier`, `quadrant`, `code` (exact `point:action:date`), `center`, all in the URL; no sortable columns (risk-first order comes from the server). Reads that hit the planning lock get 429 and retry with backoff (`scheduling-queries.ts:14-28`).
- **Generate:** idempotent per epi week; skips closed quadrant versions; failures roll back domain rows and courier changes (`test_failed_generation_rolls_back_domain_and_courier_changes`).
- **Reassign:** 1–200 task ids, a courier in scope, `expected_revision`; any completed task aborts the whole request (`task_completed`).
- **States:** a failed day read retries without losing the selected courier (Vitest); read-only `/me` hides the management controls (Vitest).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two supervisors reassign at once | the loser gets 409, the first owner is kept | `test_scheduling_b_12.py::test_racing_reassign_retains_prior_owner_and_loser_has_explicit_conflict` |
| Generation or read during another write | 429, retried by the screen | `scheduling-queries.ts:14-28`; `test_busy_affected_courier_returns_retryable_429_without_partial_writes` |
| A day read fails | inline error with retry | Vitest "W26 reports a failed day read and retries…" |
| Empty explicit scope | denied before any read | Vitest "W25-W27 deny an explicit empty scope before reading domain data" |
| Phone offline | tasks arrive at the next bootstrap / sync | see FLD-03 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/scheduling/w26.test.tsx` (7), `week-dates.test.ts`, `task-lateness*.test.ts(x)` | `cd web && npx vitest run src/operations/reviews src/scheduling src/incidents src/releases` | 28 files, 144/144 pass (shared run) |
| Backend | `test_scheduling_b_12.py` (31), `test_scheduling_center_history_419.py` (7) | pytest in `wbflows-api-1`, DB `wbf_b` | 229/229 pass (shared run) |
| Mobile | `day-plan.test.ts`, `m-06.test.ts`, `capture-assignment-refresh.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 63/63 pass |

## Gaps found in this flow
- **SUP-04-G1:** `POST /schedule/generate/` accepts any date and silently plans its epi week (W4b → `created 0`). A typo in the week cannot be noticed from the response. Blocks: no / no. Destination: backlog.
- **SUP-04-G2:** a generated week without a risk import has no category on any task (W4), so "sorted by risk" (`docs/web-screens.md:62`) has nothing to sort by. This is expected data, but the #431 script must import risk (SUP-05) before generating. Destination: #431.
- **SUP-04-G3:** the coordinator cannot open W26 (see SUP-03-G2).
- **Phone (NO VERIFICADO, #431):** P9 after a bulk reassignment and a generated week on the S24.

## Questions for the owner
1. Should "Armar la semana" refuse a week without a risk import, or plan it unsorted as today?
