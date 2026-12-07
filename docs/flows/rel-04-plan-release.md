# REL-04: plan a release on a permit (W45), reaching the courier

- **Roles:** whoever holds `schedule.manage` **and** `permit.manage` (today only admin); supervisor reassigns the planned task in W26; the courier receives it as a release task.
- **Goal:** from the permit record (W45 "Plan release") pick a release point of the permit's quadrant, a courier of its center and a day; the server creates one release task that the courier sees in the day plan and in the permit's capture tasks.
- **Priority:** P1.
- **Status:** **ROTO on master** (4c6456d0) in the web: the plan dialog cannot list release points (`GET /release-points/` → 500, REL-04-G1). **Fixed on `develop`** in commit 10b204f7 (merge 11d7943b), with regression tests in `backend/tests/test_release_points_api_list.py`. Pending the milestone merge to master. The API path (plan → task → phone → W26 reassign) is COMPLETO-RECORRIDO as admin. Capture of the planned release is in [fld-10-record-release.md](fld-10-record-release.md); W26 reassignment in [sup-04-weekly-schedule.md](sup-04-weekly-schedule.md).

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W45)
  participant API as API
  actor S as Supervisor (W26)
  participant P as Phone courier
  A->>API: GET /release-points/?quadrant=&page_size=200 (500 today)
  A->>API: GET /lookups/users/?center=
  A->>API: POST /permits/{id}/schedule/ {release_point_id, courier_id, due_date, expected_revision}
  API->>API: ScheduleTask action release, code RP-...:release:date
  P->>API: GET /field/bootstrap/ -> assignments + capture.tasks
  S->>API: POST /schedule/reassign-pending/ -> new owner
  P->>API: sync -> 400 invalid_cursor, re-bootstrap
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W45 plan dialog | load release points | `GET /release-points/?quadrant=…&page=1&page_size=200` (`web/src/releases/plan/plan-query.ts:14-38`) | **500** `AttributeError` | — | ROTO (L1) |
| 2 | W45 plan dialog | load couriers | `GET /lookups/users/?center=` | 3 couriers | — | COMPLETO-RECORRIDO (L2) |
| 3 | W45 | plan | `POST /permits/{id}/schedule/` (`web/src/releases/plan/use-plan-release.ts:38`) | 201, task `RP-Q-MER-08:release:2026-12-08`; dialog shows the created task | phone | COMPLETO-RECORRIDO via API (L4c) + Vitest `w-45-plan.test.tsx` "sends release_point_id, courier, day and the permit revision, and shows the task" |
| 4 | phone | bootstrap | `GET /field/bootstrap/` | task in `assignments` (kind task, action release, `release_point_code`, location) and in the permit `capture.tasks` | FLD-10 | COMPLETO-RECORRIDO (M1) |
| 5 | W26 | see and reassign the task | `GET /schedule/`, `POST /schedule/reassign-pending/` | listed as action release (no category); 200, new owner courier-6 | phone | COMPLETO-RECORRIDO (M2, M3) |
| 6 | phones | pull the change | `POST /field/sync/` → 400 `invalid_cursor`; `GET /field/bootstrap/` | courier-6 `capture.tasks` has the task, `owner_revision 2` | FLD-10 | COMPLETO-RECORRIDO (M4, M5); `test_release_cursor_owner_360.py::test_own_reassignment_outside_task_window_still_invalidates_cursor` |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `rel04.py`, `rel04b.py`, `rel04c.py` (scratchpad `replay/b2`). Permit `PERMIT-WBF-B08`, release point `RP-Q-MER-08`, center C-DEMO-01.

- **L1:** the exact W45 call, the same without filter, as coordinator, and `GET /release-points/{id}/` all → 500: `'ReleasePointViewSet' object has no attribute 'version_model'` at `backend/geography/views.py:119`. `ReleasePointViewSet` (`backend/geography/release_point_views.py:71-88`) inherits `GeographyViewSet.get_queryset` but never sets `version_model` / `version_parent_field`. Introduced by commit `a52cfdf8` ("perf(backend): remove N+1 queries…"). No backend test lists release points; Vitest mocks the call. The release point id for the replay was read with a read-only ORM query.
- **L3:** `demo-regulatory` and `demo-coordinator` → 403; `demo-supervisor-2` → 404 (the permit is outside its scope). Only `demo-admin` can plan.
- **L4:** `expected_revision 0` → 400 `min_value`; past day 2026-12-01 → 409 `release_schedule_blocked` (same code as a blocked permit).
- **L4c:** admin planned for `demo-courier-1` by mistake → 201 task `378a7db1…`. **L5:** a second plan on the same point and day for courier-6 → 409 `release_schedule_conflict` (one task per point and day).
- **M3:** supervisor-2 moved the task to courier-6 in W26 (200, schedule revision 41). courier-6 eligibility lists entries with `training_eligible false`, so capture could be blocked by training (FLD-10).
- **Beat:** `CELERY_BEAT_SCHEDULE` (`backend/config/settings/base.py:400`) has no release or scheduling job, so nothing changes the task on its own.
- **Data left changed:** task `378a7db1…` (2026-12-08) owned by courier-6, ownership revision 5; the permit was later suspended in [rel-03-suspend-permit.md](rel-03-suspend-permit.md), so the task stays pending and cannot be recorded.

## Lists, states and validations
- **Dialog:** release points of the permit's quadrant (page 200), couriers of the permit's center, a day; sends `expected_revision` of the permit.
- **Blocked permit:** the action is disabled with the reason; without the permission it is not rendered (Vitest "a blocked permit shows the action disabled with the reason…", "without schedule.manage the action is not rendered").
- **Server:** day not in the past and within validity, one task per point and day, courier in the center, permit not blocked.
- **List of planned releases:** none in W45; only the summary of the task just created (`use-plan-release.ts`). W26 is the only list.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Permit changed meanwhile | 409 on stale revision | `test_permit_api_116.py`; Vitest |
| Same point and day planned twice | 409 `release_schedule_conflict` | L5 |
| Permit suspended after planning | task stays pending; capture rejected | REL-03 S9, S12 |
| Phone holds an old cursor after reassignment | 400 `invalid_cursor`, phone re-bootstraps | M4; `sync-failure.ts:69` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/releases/plan/w-45-plan.test.tsx` (3) | `cd web && npx vitest run src/operations/reviews src/scheduling src/incidents src/releases` | 28 files, 144/144 pass (shared run) |
| Backend | `test_release_points_441.py` (12), `test_release_cursor_owner_360.py` (3), `test_releases_concurrency_116.py`, `test_permit_api_116.py` | pytest in `wbflows-api-1`, DB `wbf_b` | 229/229 pass (shared run); none calls `GET /release-points/` |
| Mobile | `release-domain` (13), `capture-assignment-refresh` (5), `day-plan` (5) | `cd mobile && node --experimental-strip-types --test test/<file>` | all pass |

## Gaps found in this flow
- **REL-04-G1:** `GET /release-points/` (list and detail) returns 500 (`backend/geography/views.py:119`, `backend/geography/release_point_views.py:71-88`). The W45 plan dialog and the W23 map editor (`web/src/quadrants/editor/editor-query.ts:84`) cannot load release points. Blocks: yes / yes. Destination: none. Fixed on `develop` (10b204f7, merge 11d7943b) with `backend/tests/test_release_points_api_list.py`; pending the milestone merge to master. Re-check in #431 once merged.
- **REL-04-G2:** only admin can plan (needs `schedule.manage` + `permit.manage`); coordinator and regulatory get 403. Same role question as FLD-10-G1. Destination: #431 after owner Q1.
- **REL-04-G3:** a past day returns `release_schedule_blocked`, the same code as a blocked permit, so the dialog shows the wrong reason. Blocks: no / no. Destination: backlog.
- **REL-04-G4:** no list of planned releases per permit in W45; W26 is the only place to see them. Destination: backlog.
- **Phone (NO VERIFICADO, #431):** P9/P10 release task after a W26 reassignment on the S24.

## Questions for the owner
1. Who plans releases: admin only, coordinator, or regulatory?
2. Should the permit record list its planned releases?
