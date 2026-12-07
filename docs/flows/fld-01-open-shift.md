# Flow FLD-01: courier opens a shift with motorcycle checks, the office sees it live

- **Roles:** courier (mobile P3–P7), supervisor (web W28 live map, W29 shift record).
- **Goal:** the courier picks a motorcycle, answers the safety checklist, records the odometer (optional photo) and opens the shift. The opening reaches the server as an idempotent `shift.open` event. The supervisor sees the open shift, its last position and the day's tasks in W28.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path. Mobile screens are COMPLETO-AUTO (node tests) and NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P3-P7)
  participant M as Phone (SQLite draft + outbox)
  participant API as POST /api/v1/field/sync/
  actor S as Supervisor (W28 / W29)
  C->>M: Home -> Abrir jornada: motorcycle (list or QR), checklist, odometer (+photo), map check
  M->>M: durable draft, gate (checklist complete, severe -> no departure), outbox shift.open (client UUID)
  M->>API: batch {device_id, sent_at, events[shift.open]}
  API->>API: motorcycle known/usable/free, no open shift, odometer range, check items exist
  alt all ok
    API-->>M: accepted -> Shift OPEN + MotorcycleCheck rows
  else severe check or odometer decreased
    API-->>M: in_review (severe also blocks the motorcycle)
  else bad motorcycle / already open / bad item
    API-->>M: rejected with code
  end
  M->>API: track.segment (positions)
  S->>API: GET /shifts/?status=open, /shifts/positions/, /shifts/{id}/track/, /schedule/?week&courier
  Note over S: W28 lists the shift, its dot and the courier's tasks; W29 opens the record
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P (login) | courier signs in on the phone | `POST /auth/login/` with `device_id` | Device + Bearer | Home | COMPLETO-RECORRIDO (R1) |
| 2 | Home (P3 tile) | phone has the catalog, rules and open-shift snapshot | `GET /field/bootstrap/`, `/field/catalog/`, `/field/rules/` | `open_shift: null`; catalog carries `motorcycles[]` (code, plate, `is_blocked`) and `motorcycle-check-item` (brakes, tires, lights, horn, mirrors, fuel) | P4 | COMPLETO-RECORRIDO (R1) |
| 3 | P4–P6 | choose motorcycle (`MotorcycleList` / `MotorcycleScanner`), answer checklist, odometer + optional photo | none (local) | durable draft; gate blocks missing/empty checklist, unanswered/Other, missing maps when the rule asks | P7 | COMPLETO-AUTO (`mobile/test/m-04.test.ts`, `shift-open-photo.test.ts`); screens NOT VERIFIED on device (#431) |
| 4 | P7 | confirm departure | sync `shift.open` `{motorcycle_code, odometer_km, checks[], note?, evidence_ids?}` | Shift OPEN (`JOR-0273`), one `MotorcycleCheck` per line | work | COMPLETO-RECORRIDO (R3: `accepted`) |
| 5 | (background) | phone uploads GPS track | sync `track.segment` | `TrackSegment` | W28 dot | COMPLETO-RECORRIDO (R4) |
| 6 | W28 `/operations/live` | supervisor watches open shifts | `GET /shifts/?status=open&page_size=…` (`use-live-shifts.ts:22`), `GET /shifts/positions/` and `GET /shifts/{id}/track/` (`track/track-queries.ts:27,46`), `GET /schedule/?week&courier&page&page_size=10` (`use-live-tasks.ts`) | shift row, last position with age, task page | W29 | COMPLETO-RECORRIDO (R5) + Vitest `W28Page.test.tsx` 11/11 |
| 7 | W29 `/operations/shifts/JOR-0273` | open the record | `GET /shifts/{id}/` | summary: courier, motorcycle, odometers | — | COMPLETO-RECORRIDO (R6) + Vitest `W29Page.test.tsx` 17/17. The checklist results are returned but not shown (G2) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts outside git (`scratchpad/replay/a/fld01.py`), run in the API container. Courier `demo-courier-3`, motorcycle `M-DEMO-03`.

- **R1:** mobile login 200, bootstrap 200 (`open_shift: null`), catalog 200 (`catalogs`, `motorcycles`, `version`), rules 200. `departure_requires_offline_map = 0` in the demo seed.
- **R2 (rejections):** unknown motorcycle `M-NOPE-99` → `rejected motorcycle_unknown`; unknown check item → `rejected invalid_payload {checks: [unknown_item]}`; odometer 10^9 → `rejected odometer_out_of_range {max_km: 999999}`.
- **R3:** `shift.open` on `M-DEMO-03`, odometer 8124 (previous highest 8117), brakes `minor` with note, rest `ok` → `accepted`. Resend of the same UUID → same `accepted` result (idempotent). A second opening with a new UUID → `rejected shift_already_open {shift_id}`.
  - First attempt with `demo-courier-2` on `M-DEMO-02` → `rejected motorcycle_in_use`: another agent's courier held that motorcycle. That is the real "motorcycle in use" path, also proven.
- **R4:** `track.segment` with 2 positions → `accepted`. A fresh bootstrap returns `open_shift {code JOR-0273, motorcycle_code M-DEMO-03, current_start_km 8124}` (this is what a reinstalled phone recovers, #383).
- **R5:** `demo-supervisor` web session. `GET /shifts/?status=open` → 200, count 2 (the supervisor's center scope; 3 shifts were open in the org), JOR-0273 with its 6 checks. `GET /shifts/positions/` → JOR-0273 at 20.9549, -89.6074, accuracy 6 m. `GET /shifts/{id}/track/` → 1 segment, 2 positions, `pending_review_count 0`. `GET /schedule/?week=2026-12-07&courier=…&page_size=10` → count 16 tasks.
- **R6:** `GET /shifts/{id}/` → `status open`, `odometer_open_km 8124`, `checks[0] = brakes minor "tire pressure low"`.
- **R7:** `demo-warehouse` (no `shift.read`) → `GET /shifts/` 403 `permission_denied`.
- Left in place for #431: shift JOR-0273 stays OPEN on M-DEMO-03 (used by FLD-02/04/07/10).

## Lists, states and validations
- **W28:** reads all open shifts in one page (`page_size` = MAX_PAGE), no filters; the task list per courier is server-paged (10). A position older than `track_upload_interval_seconds` (300 s in the seed) is shown as stale in words. Without `courier_track.read` no position is requested. Failed track read keeps the board and offers retry.
- **W29:** see SUP flows; approve/observe need `shift.validate` and a closed shift.
- **Phone validations (m-04):** checklist complete, no unanswered/Other; a severe answer enqueues the opening but forbids departure; odometer lower than the last value warns but does not block; map readiness required only when the rule says so.
- **Server validations:** motorcycle known, not blocked, not in use; center active; one open shift per courier; shift UUID unused; odometer ≤ 999 999; check items exist in the catalog. Severe check → `in_review severe_check` and motorcycle blocked; odometer decrease → `in_review odometer_decreased` (`backend/shifts/services.py:85-113`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network / app restart | draft and step survive; retry sends the original UUID once | `m-04.test.ts` "AC flow: restart preserves step and UUID…", "AC offline: retry sends original UUID once…" |
| Session expired / revoked during catalog or rules download | refresh once with the rotated bearer; `session_revoked` closes auth but keeps the draft | `shift-open-session.test.ts` |
| Server rejects the motorcycle | departure stops, outcome shown truthfully | `m-04.test.ts` "AC blocked: server motorcycle rejection stops departure…"; R2/R3 |
| Severe check | opening enqueued, departure forbidden even after restart | `m-04.test.ts` "AC severe…"; `backend/tests/test_shift_events.py::test_a_severe_check_retains_a_derived_hold_without_operational_effects` |
| Shift already open on the server (phone data loss) | recovery gate with the server shift; close then reopen | `shift-recovery*.test.ts`, `reopen-shift.test.ts`; R4 `open_shift` snapshot |
| Same UUID resent | stored result returned | R3 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-04.test.ts`, `shift-open-photo.test.ts`, `shift-open-session.test.ts`, `shift-recovery.test.ts`, `reopen-shift.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 41/41 pass |
| Web | `src/operations/live/W28Page.test.tsx`, `src/operations/W29Page.test.tsx`, `src/scheduling/task-lateness-ui.test.tsx` | `cd web && npx vitest run <paths>` | 11/11, 17/17, 4/4 pass |
| Backend | `test_shift_events.py` (42), `test_shift_api.py` (20), `test_shift_open_evidence_260.py` (5), `test_open_shift_snapshot_383.py` (6), `test_shift_guard.py` (13) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | 86/86 pass (part of a 371/371 run, 24 min 58 s) |
| E2E | `web/e2e/shifts.spec.ts` exists (mocked API); not run here | — | — |

## Gaps found in this flow
- **FLD-01-G1:** the server accepts `shift.open` with an empty or partial checklist (`backend/shifts/payloads.py:31-33` `allow_empty=True`; `_resolve_check_items` only checks that given items exist). The pilot opened with `checks: []` and got `accepted`. Only the phone enforces completeness. Blocks integral test: no. Production: no (the phone is the only client). Destination: backlog (or owner decision, see questions).
- **FLD-01-G2:** the supervisor cannot see the checklist answers. `GET /shifts/{id}/` returns `checks[]` with `minor` results and notes (R6), but W29 only shows courier, motorcycle and odometers (`web/src/operations/shift-summary-facts.ts:18-21`) and W28 shows none. A `minor` fault ("tire pressure low") is invisible on the web. Blocks: no. Destination: backlog.
- **FLD-01-G3:** the severe-check path was not replayed live: it blocks a shared demo motorcycle that other replays use. It is proven by `test_shift_events.py` and `m-04.test.ts`. Not a defect; the #431 script should replay it on a dedicated motorcycle.
- **Phone (NO VERIFICADO, #431):** P3–P7 rendering, the camera for the odometer photo, the motorcycle QR scan, the offline-map readiness check on the S24.

## Questions for the owner
- Should the server refuse a `shift.open` whose checklist does not answer every active item (today only the phone checks)?
- Should a `minor` checklist answer reach the supervisor (W28/W29 badge or a fleet note), or is it only stored?
- Is the odometer photo optional by design? Today the phone and the server both accept an opening without it.
