# Flow FLD-04: courier places an ovitrap (P13), the office sees it

- **Roles:** courier (mobile P11 scanner → P13 place), supervisor (web W4 point page, W30 when a gate fires); coordinator creates the sampling point beforehand (W23/W24, `sampling_point.create`).
- **Goal:** on a free sampling point the courier scans a label, takes the photo, prepares the trap and confirms. The placement reaches the server as an idempotent `ovitrap.place` event that creates the ovitrap and its code, or waits in review when a GPS/speed/due gate fires.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path. Mobile P13 is COMPLETO-AUTO (node tests) and NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor K as Coordinator (W23/W24)
  participant API as API
  participant M as Phone (P11 / P13, SQLite outbox)
  actor C as Courier
  actor S as Supervisor (W4 / W30)
  K->>API: POST /sampling-points/ {block, code, location}
  API-->>M: bootstrap / changes: sampling_points[] (new point, version 1)
  C->>M: P13: point -> label (QR or typed OVT code) -> photo -> prepare -> confirm
  M->>API: upload photo (POST /field/uploads/, PUT, finalize)
  M->>API: sync ovitrap.place {sampling_point_id, ovitrap_id (label UUID), supply_refs[], evidence_ids[]}
  API->>API: point in scope, identity unused, point free, GPS distance/accuracy, speed, due date
  alt gates pass
    API-->>M: accepted -> Ovitrap (code from the label or next OVT-xxxx) + PlacementAttempt
  else gate fires
    API-->>M: in_review (ovitrap_too_far, ovitrap_speed_anomaly, capture_before_due…) -> W30
  else
    API-->>M: rejected (ovitrap_point_occupied, ovitrap_identity_used, point inaccessible)
  end
  S->>API: GET /ovitraps/?point=…, /ovitraps/{id}/history/
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W23/W24 editor | coordinator adds a sampling point to a block | `POST /sampling-points/` (`web/src/quadrants/editor/use-editor-saves.ts:120`) | point `Q-MER-04-B2-P9`, version 1 | phone | COMPLETO-RECORRIDO (P1: 201) |
| 2 | (background) | phone downloads the point | `GET /field/bootstrap/` | point in `sampling_points[]` | P13 | COMPLETO-RECORRIDO (P2) |
| 3 | P13 (`features/ovitrap-check/OvitrapScreen.tsx`, place pages `capture-pages.ts:28`) | label (`LabelPage`), photo, prepare, confirm | `GET /field/ovitrap-labels/` (label pool) | draft; label must be free; photo required to move on (`capture-pages.ts:73-76`) | sync | COMPLETO-AUTO (`m-08.test.ts`, `ovitrap-place-label.test.ts`, `place-after-assignment-publish.test.ts`); NOT VERIFIED on device |
| 4 | (background) | photo upload + event | `/field/uploads/` ×3, sync `ovitrap.place` | `Ovitrap` OVT-0117 + `PlacementAttempt` with `evaluated_rules` (max distance 50 m, max accuracy 50 m, speed lock 10 km/h) | W4 | COMPLETO-RECORRIDO (P4, P5) |
| 5 | W4 `/quadrants/Q-MER-04/points/Q-MER-04-B2-P9` | supervisor reads the point | `GET /ovitraps/?point=…`, `GET /ovitraps/{id}/history/` | OVT-0117 active; history lists every attempt at the point with its ingest status | — | COMPLETO-RECORRIDO (P6) + Vitest `src/quadrants/point` 10/10 |
| 6 | W30 | a gated placement waits for a decision | `GET /review-items/` | `ovitrap_too_far` item pending | SUP-01 | COMPLETO-RECORRIDO (P3) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a/fld04.py`. Courier `demo-courier-3`, open shift JOR-0273. All 16 points of Q-MER-04 already had an ovitrap, so the coordinator created a new one.

- **P1:** `demo-coordinator` `POST /sampling-points/ {block: Q-MER-04-B2, code: Q-MER-04-B2-P9, location: [-89.6068, 20.9576]}` → 201 (first run; the rerun reused the point).
- **P2:** courier bootstrap lists the point (`version 1`). `GET /field/ovitrap-labels/` → `{"labels": []}`: the demo has no unplaced printed labels (G2).
- **P3:** place on occupied `Q-MER-04-B2-P5` → `rejected ovitrap_point_occupied`. Place on the new point with GPS ~1.1 km away → `in_review ovitrap_too_far` (left pending in W30).
- **P4:** photo upload: 201 / 204 / 200 `verified`.
- **P5:** `ovitrap.place` with a fresh QR UUID not in the pool, GPS on the point (5 m), the photo → `accepted`; the server allocated code `OVT-0117`. Resend same UUID → same `accepted`. Same `ovitrap_id` on another point → `rejected ovitrap_identity_used`.
- **P6:** `demo-supervisor` `GET /ovitraps/?point=…` → count 1, OVT-0117, `evidence_ids` = the photo, `evaluated_rules` pinned. `GET /ovitraps/{id}/history/` → entries for the point: the `in_review` far placement, the `accepted` placement (later the FLD-07 relocations). Fresh phone bootstrap lists OVT-0117 on the point.

## Lists, states and validations
- **W4:** see the pilot ([ovitrap-check.md](ovitrap-check.md)): voided rows hidden behind "Show voided"; history hidden without `ovitrap.read`/`reading.read`.
- **Phone validations:** the label must be an ovitrap QR or a typed OVT code from the pool; a label already on a downloaded trap is refused and says where; manual UUID allowed for a damaged sticker; photo required; out-of-assignment points refused; GPS line shows searching / ready with accuracy / missing.
- **Server validations:** point accessible in the courier's scope; `ovitrap_id` never used; no active ovitrap on the point; GPS within `max_distance_to_point_m` and `max_gps_accuracy_m`; implied speed; early capture against a scheduled due date (`check_capture_due`, `backend/ovitraps/findings.py:126`). Payload is strict (unknown keys rejected).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network / cold restart | draft restored; interrupted upload sends the original UUID once | `m-08.test.ts` "AC3: cold SQLite reopen restores draft and interrupted upload sends the original UUID once" |
| SQLite commit fails | draft and evidence kept; never shown as saved | `m-08.test.ts` "AC3: failed SQLite commit retains draft/evidence…" |
| Assignment revoked while drafting | capture blocked, draft kept | `m-08.test.ts` "AC3: a revoked downloaded assignment blocks capture without losing its draft" |
| Shift blocked (severe check in review) | entry and save blocked | `m-08.test.ts` "regression: real departure authorization blocks severe_check in_review at entry and save" |
| Point occupied / identity reused | rejected | P3, P5; `test_ovitraps_b_14.py` |
| Speed anomaly | in review without a new placement | `test_ovitraps_b_14.py::test_speed_anomaly_reviews_without_a_new_placement` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-08.test.ts`, `ovitrap-place-label.test.ts`, `place-after-assignment-publish.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 42/42 pass |
| Web | `src/quadrants/point/point-page.test.tsx`, `point-history.test.ts` | `cd web && npx vitest run src/quadrants/point` | 10/10 pass |
| Backend | `test_ovitraps_b_14.py` (66) | pytest in `wbflows-api-1`, DB `wbf_a` | 66/66 pass |

## Gaps found in this flow
- **FLD-04-G1:** the server does not require a placement photo. `place_ovitrap` stores `evidence_ids` unverified and never calls `require_event_evidence` (`backend/ovitraps/services.py:60-108`), while relocation/replace/remove do (`backend/ovitraps/lifecycle/services.py:119-123`). Only the phone enforces it (`mobile/src/features/ovitrap-check/capture-pages.ts:73-76`). Read in code, not replayed with an empty list. Blocks integral test: no. Production: no (the phone is the only client), but it weakens the audit trail. Destination: backlog.
- **FLD-04-G2:** the demo has no free printed ovitrap labels (`/field/ovitrap-labels/` → empty). A typed OVT code cannot be used; only a scanned QR or manual UUID, and the server then mints the next OVT code. The #431 tester must mint and print labels first (W19). Blocks integral test: yes for the typed-code path. Destination: #454 (label lifecycle: to-label queue) and #431 script.
- **FLD-04-G3:** the seed schedules no `place` tasks for courier-2 or courier-3 this week (their 32 tasks are all `check`), and every Q-MER point already has a trap. A placement can only be replayed after creating a point. Blocks integral test: no (create a point as in P1). Destination: #431 script.
- **Phone (NO VERIFICADO, #431):** P11 camera scan of the label, P13 photo, GPS fix quality on the S24.

## Questions for the owner
- Should the server reject (or review) a placement without a photo, as it does for relocate/replace/remove?
