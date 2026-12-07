# Flow FLD-03: the W26 schedule becomes the courier's day plan (P9) and map (P10)

- **Roles:** supervisor (web W26: week/day schedule, reassign pending tasks; `schedule.manage`), courier (mobile P9 "Mi día / Mi ruta", P10 map).
- **Goal:** the tasks the office schedules for a courier (check / place / remove / release, per day, sorted by risk) are downloaded to the phone, offered for today and overdue days, and drawn on the map. A reassignment in W26 reaches the phones as a delta.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path (W26 reads and reassignment, bootstrap, deltas, zones). P9/P10 are COMPLETO-AUTO (node tests) and NOT VERIFIED on the device; offline map tiles are not configured in the demo seed.

## Diagram

```mermaid
sequenceDiagram
  actor S as Supervisor (W26)
  participant API as API
  participant M as Phone (DayStore SQLite)
  actor C as Courier (P9 / P10)
  S->>API: GET /schedule/?week&day&courier&page (tasks + load + revision)
  opt reassign
    S->>API: POST /schedule/reassign-pending/ {task_ids, courier, expected_revision}
  end
  M->>API: GET /field/bootstrap/ (If-None-Match) -> assignments[] (quadrant + tasks), sampling_points, ovitraps, permits
  M->>API: POST /field/sync/ {events, cursor} -> changes.assignments (upsert / remove)
  M->>API: GET /field/zones/ (quadrant rings for P10)
  C->>M: P9 lists today + overdue (this epi week), next task, lateness; P10 draws the week's points
  C->>M: Start -> P13/P14/P15-P17/P18 (other flows)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W26 `/quadrants/schedule` | supervisor opens the week, then a day and a courier | `GET /schedule/?week=…&page_size=25` and `&day=…&courier=…` (`scheduling-queries.ts:42-66`) | rows `code, action, date, courier, is_completed, blockers, load`; page meta `revision`, `load[]`, `target` | reassign | COMPLETO-RECORRIDO (D1) + Vitest `w26.test.tsx` 9/9 |
| 2 | W26 "Reassign pending" | move one pending task to another courier | `POST /schedule/reassign-pending/` (`use-scheduling-writes.ts:48`) | new owner, schedule revision +1 | phones | COMPLETO-RECORRIDO (D4, D5) |
| 3 | (background) | phone downloads the plan | `GET /field/bootstrap/` (`features/day/bootstrap-transport.ts:13`, quoted ETag) | `assignments[]`: 1 quadrant assignment + 16 tasks for `demo-courier-2` (7 due today); 304 on an unchanged bundle | P9 | COMPLETO-RECORRIDO (D2) |
| 4 | (background) | phone pulls deltas with its cursor | `POST /field/sync/ {events: [], cursor}` | `changes.assignments`: `{action: remove, resource_type: task, resource_id}` for the moved task | P9 refresh | COMPLETO-RECORRIDO (D6) |
| 5 | P9 (`features/day/P9Screen.tsx`) | courier sees today + overdue of the current epi week, next task, lateness from organization midnight | none (local, `day-plan.ts`) | Start offered only for today/overdue | capture | COMPLETO-AUTO (`day-plan.test.ts`, `day-plan-ui.test.ts`, `m-06.test.ts`); NOT VERIFIED on device |
| 6 | P10 (`features/day/P10Screen.tsx`) | map of this week's points, quadrant outlines, locate-me | `GET /field/zones/` | quadrant rings | capture | COMPLETO-RECORRIDO (D3: 200, rings) + COMPLETO-AUTO (`day-map-*.test.ts`, `map-day-behavior.test.ts`); tiles NOT VERIFIED (no manifests in the seed) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a/fld03.py`, `fld03b.py`. Supervisor `demo-supervisor`; couriers `demo-courier-2` (Q-MER-03) and `demo-courier-3` (Q-MER-04).

- **D1:** `GET /schedule/?week=2026-12-07&page_size=25` → 200, count 123, `revision 30`, `load[]` per courier (15 for courier-2, 17 for courier-3), `target 40`. Day + courier filter → count 7, all `check`.
- **D2:** courier-2 bootstrap → 16 tasks (7 today, 2026-12-07). Second `GET /field/bootstrap/` with `If-None-Match: "<bundle_version>"` → 304.
- **D3:** `GET /field/zones/` → 200, one `{id, code, ring}` per quadrant in the courier's scope; it includes Q-MER-01 and Q-MER-02, not only the assigned Q-MER-03 (the bootstrap `capture_context` grant has `centers.mode = all`).
- **D4:** reassign with `expected_revision 0` → 409 `stale_revision`.
- **D5:** reassign task `Q-MER-03-B2-P1:check:2026-12-08` to courier-3 with `expected_revision 30` → 200 `revision 31`, owner revision 2.
- **D6:** courier-2 `sync(cursor)` → `changes.assignments` = `[{sequence 333, action: remove, resource_type: task, resource_id: 875db7b6…}]`. Courier-3 fresh bootstrap now lists the task; courier-2's does not.
- **D7:** reassign back to courier-2 → 200 `revision 32` (data restored).
- **D8:** `demo-warehouse` `GET /schedule/` → 403; `demo-entomologist` (`schedule.read` only) reassign → 403.
- Not replayed: `POST /schedule/generate/ {week}` (would create a week of tasks for every courier on the shared stack). It is covered by `test_scheduling_b_12.py`.

## Lists, states and validations
- **W26:** server paging (25), filters `week`, `day`, `courier`, `quadrant`, `code`, `center` in the query string; no sortable columns (risk-first order comes from the server). Completed tasks cannot be reassigned and the UI says why (Vitest "W26 explains why completed tasks cannot be reassigned"). 409 refreshes ownership and asks for an explicit retry. Read-only `/me` hides the management controls.
- **P9:** only pending tasks due today or earlier in the current epi week (ISO or MMWR per organization); future tasks visible without Start; lateness counts whole hours from local midnight, then days; at the next epi week unfinished tasks say "Not done".
- **P10:** points of today's operational epi week only; empty day is an inline message; layer dots use patterns, not color alone; locate-me uses the foreground permission flow.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Phone cold start offline | cached assignments, risk and manifests survive | `m-06.test.ts` "AC cold start…" |
| Task removed or reassigned while work is pending | pending work stays visible; old versions cannot resurrect a removal | `m-06.test.ts` "AC delta: removal or reassignment keeps pending work visible…"; D6 |
| Interrupted bundle replacement | projections and metadata roll back | `m-06.test.ts` "AC storage…" |
| Access revoked | downloads removed, unsent evidence kept | `m-06.test.ts` "AC scope…", "AC access errors…" |
| Invalid cursor | unconditional bootstrap before resending | `m-06.test.ts` "AC restart recovery…" |
| Stale W26 revision | 409 `stale_revision`, explicit retry | D4; `w26.test.tsx` "W26 refreshes current ownership on 409…"; `test_scheduling_b_12.py::test_racing_reassign_retains_prior_owner_and_loser_has_explicit_conflict` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-06.test.ts`, `day-plan.test.ts`, `day-plan-ui.test.ts`, `day-map-entry.test.ts`, `day-map-live.test.ts`, `day-map-ui.test.ts`, `map-day-behavior.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 89/89 pass |
| Web | `src/scheduling/w26.test.tsx` (9), `task-lateness.test.ts` (13), `task-lateness-ui.test.tsx` (4), `week-dates.test.ts` (1), `scheduling-routes.test.ts` (4) | `cd web && npx vitest run <paths>` | 31/31 pass |
| Backend | `test_scheduling_b_12.py` (71), `test_courier_plan_refresh.py` (4), `test_field_zones.py` (2) | pytest in `wbflows-api-1`, DB `wbf_a` | 77/77 pass |

## Gaps found in this flow
- No defect found on the server or web path.
- **FLD-03-G1:** the demo seed publishes no offline map manifests (`map_manifest_ready: false`, `map_manifests: []`) and sets `departure_requires_offline_map = 0`. P10 therefore runs without tiles on `wbflows`. The tile source is a client decision (CLAUDE.md lessons). Blocks integral test: yes for the map part of #431, unless the tester loads tiles (flow GEO-04). Production: yes until a tile source exists. Destination: #431 (checklist item: load a map manifest before the field run) and GEO-04.
- **Phone (NO VERIFICADO, #431):** P9/P10 rendering on the S24, MapLibre camera fitting, the external navigation handler, TalkBack.

## Questions for the owner
- Couriers in the demo get every quadrant of the organization (capture grant "all centers"), so `/field/zones/` returns all of them. Should a courier's grant be limited to the centers or quadrants they work in?
