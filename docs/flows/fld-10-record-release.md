# Flow FLD-10: courier records a mosquito release (P18, P19), the office sees it in W46

- **Roles:** courier (mobile P18 capture, P19 blocked release), supervisor (W30: accepts the transit review), coordinator and regulatory (W46 releases, `release.read`). Upstream: warehouse (W18 lot conditions, W15 delivery), admin (W45 plan: release task on a release point).
- **Goal:** with a permit, a release device, a received biological lot, a planned release task and valid training, the courier releases at the release point and records quantity, GPS and photo. The event `release.record` reaches the server; after the transit review the release appears as `LIB-xxxx` in W46.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path (custody chain, plan, capture, review, W46). Mobile P18/P19 are COMPLETO-AUTO (node tests) and NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor W as Warehouse (W18 / W15)
  actor A as Admin (W45 plan)
  participant API as API
  participant M as Phone (P18 / P19)
  actor C as Courier
  actor S as Supervisor (W30)
  actor K as Coordinator (W46)
  W->>API: POST /lots/{id}/conditions/ (day slots) ; POST /courier-assignments/ ; intent + release
  C->>M: P8 receipt (FLD-02) -> custody of the lot
  A->>API: POST /permits/{id}/schedule/ {release_point_id, courier_id, due_date, expected_revision}
  API-->>M: bootstrap: permits[].capture {devices, tasks}, eligibility, assignments (release task)
  C->>M: P18: task + device, quantity, GPS fix, photo (P19 if any prerequisite fails)
  M->>API: upload photo, sync release.record {permit_id, release_device_id, lot_id, quantity, schedule_task_id, training_version, evidence_ids}
  API-->>M: in_review release_transit_review_required (or rejected critical: zone, evidence, schedule…)
  S->>API: POST /review-items/{id}/accept/ {reason, expected_revision}
  API->>API: Release LIB-0016, stock consumed, task completed
  K->>API: GET /releases/?…, /releases/?code=LIB-0016, /releases/{id}/
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W18 | warehouse records the day's lot conditions | `POST /lots/{id}/conditions/` | condition readings (needed to release a biological lot) | W15 | COMPLETO-RECORRIDO (E1b: 3 × 201) |
| 2 | W15 + P8 | deliver `L-MER-WOLB-04` to the courier, signed receipt | see [fld-02-supply-receipt.md](fld-02-supply-receipt.md) | custody of 4 units | plan | COMPLETO-RECORRIDO (E1–E3) |
| 3 | W45 `/releases/permits/PERMIT-MER-04` → plan | schedule a release on `Q-MER-04-REL-P1` for the courier | `POST /permits/{id}/schedule/` (`releases/plan/use-plan-release.ts`) | `ScheduledTask` action `release` | phone | COMPLETO-RECORRIDO (E5, as admin; G1) |
| 4 | (background) | phone downloads permit capture facts | `GET /field/bootstrap/` | `permits[].capture.devices = [RD-MER-04 active]`, `tasks = [release task with location]`, eligibility `training_eligible: true` | P18 | COMPLETO-RECORRIDO (E6) |
| 5 | P18 (`features/releases/P18Screen.tsx`) / P19 | choose task + device, quantity, GPS, photo; P19 lists every failed prerequisite with no Save | none (local) | draft; Save measures fresh GPS and seals capture time | sync | COMPLETO-AUTO (`m-10.test.ts`, `release-*.test.ts`); NOT VERIFIED on device |
| 6 | (background) | photo upload + event | `/field/uploads/` ×3, sync `release.record` | `in_review release_transit_review_required` → W30 item; critical rejections otherwise | W30 | COMPLETO-RECORRIDO (E7, E8) |
| 7 | W30 `/operations/reviews` | supervisor accepts the transit review | `GET /review-items/{id}/`, `POST /review-items/{id}/accept/` | `Release LIB-0016`, receipt stock consumed | W46 | COMPLETO-RECORRIDO (E10, E11) |
| 8 | W46 `/releases/records`, `/releases/records/LIB-0016` | coordinator/regulatory read the release | `GET /releases/` (`releases-query.ts:48`), `GET /releases/?code=` (`:63`), `GET /releases/{id}/` (`:73`); "N releases in review" link via `GET /review-items/?kind=in_review` (`ReleasesInReview.tsx`) | row LIB-0016 with permit, quadrant, lot, device, task, quantity, location, provenance | — | COMPLETO-RECORRIDO (E12, E13) + Vitest `release-code-route.test.tsx` 3/3 |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a/fld10.py`, `fld10b.py`. Courier `demo-courier-3` (Q-MER-04), shift JOR-0273. Lot `L-MER-WOLB-04`, permit `PERMIT-MER-04`, device `RD-MER-04`, release point `Q-MER-04-REL-P1`.

- **E1:** warehouse `POST /courier-assignments/` (4 units) → 201.
- **E2:** release → first 409 `inventory_state_conflict` `condition_slot_missing` (unblocked by role warehouse). **E1b:** 3 × `POST /lots/{id}/conditions/` (now, 08:05, 14:05 local; 15 °C, 35 %) → 201. Release → 201.
- **E3:** signed `supplies.receive` → `accepted`.
- **E4:** `demo-supervisor` `GET /permits/{id}/` → 403 (no `permit.manage`); `demo-regulatory` → 200, revision 1.
- **E5:** supervisor `POST /permits/{id}/schedule/` → 429 `sync_in_progress` (the courier's lock was busy); admin → 201 `task_id cd676d2c…`, due 2026-12-07.
- **E6:** courier bootstrap: device RD-MER-04 active; task `Q-MER-04-REL-P1:release:2026-12-07` with location `[-89.6056, 20.9594]`; eligibility true with training version `dab9faa6…`.
- **E7 (critical rejections):** GPS 2.2 km away → `rejected release_zone_invalid {severity: critical}`; no photo → `rejected release_evidence_required {critical}`; unknown task → `rejected release_schedule_invalid {critical}`.
- **E8:** at the point, 5 m, photo, quantity 2 → `in_review release_transit_review_required`; resend same UUID → same result.
- **E9:** before the decision, `GET /releases/` (coordinator) → count 15 (seed history; this release not yet there). W30 lists the item `release_transit_review_required`, `decision_state pending`.
- **E10:** `demo-coordinator` accept → 403 (`review_item.read` only).
- **E11:** supervisor accept with reason → 201 `decision_state accepted`, `evaluation.can_accept true`, no blockers.
- **E12:** coordinator `GET /releases/` → count 16, newest `LIB-0016` (PERMIT-MER-04, L-MER-WOLB-04, 2.000000). Code lookup → 1 row. Detail → `declared_event_id` = the phone UUID, `release_device_code RD-MER-04`, `schedule_task`, `location`, `provenance` (permit version, permit type, …).
- **E13:** `demo-regulatory` `GET /releases/` → 200 (LIB-0016 first); `demo-warehouse` → 403.

## Lists, states and validations
- **W46:** server paging (25), sortable `created_at`, filters in the URL, no voided toggle (`releases-query.ts:17-23`); a table and a map; a link "N releases in review" to W30 for users with `review_item.read`. Detail opens by human code `LIB-xxxx`; an old id link still works; a foreign code shows not found.
- **P18/P19 (phone):** Save only with a complete genuine selection: own device, permit valid and not suspended, lot safe, received custody ≥ quantity (local reservations across tasks), task binding, training qualification, GPS inside the official polygon with accuracy ≤ the permit's `max_gps_accuracy_m` (15 m in the seed), photo. P19 shows each missing prerequisite with a way to report it and no Save.
- **Server validations:** the same facts are revalidated at capture (`release_zone_invalid`, `release_evidence_required`, `release_schedule_invalid`, `release_stock_unavailable`, `release_lot_blocked`, training) as critical rejections with no override. A release with genuine custody always goes to manual transit review (`backend/releases/stock.py:77-92`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Offline save, restart, retry | original UUID retried; a later critical rejection (permit suspended) is kept | `m-10.test.ts` "M10 offline save enrolls real adopted evidence, restarts and retries the original UUID before a critical suspension rejection" |
| Permit expired or suspended in cache | capture fails closed at the exact boundary | `release-domain.test.ts` "cached permit expiry and suspension fail closed…" |
| Prerequisite missing (device, lot, task, training) | P19, no Save | `release-ui.test.ts` "P19 blocks every missing or failed prerequisite…" |
| Two tasks on the same custody | cannot reserve more than received | `m-10.test.ts` "M10 two tasks cannot locally reserve more than the same genuine received custody" |
| Release outside the zone / no photo / wrong task | critical rejection | E7; `test_release_guards_116.py`, `test_releases_b_20.py::test_official_permit_safety_refuses_invalid_capture_without_override` |
| Review consumes stock once | one receipt consumed once, original result kept | `test_release_stock_116.py::test_release_review_consumes_one_real_receipt_once_and_keeps_original_result` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-10.test.ts`, `release-domain.test.ts`, `release-projections.test.ts`, `release-store.test.ts`, `release-ui.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 42/42 pass |
| Web | `src/releases/records/release-code-route.test.tsx` (3), `src/releases/plan/w-45-plan.test.tsx` (6) | `cd web && npx vitest run <paths>` | 9/9 pass |
| Backend | `test_releases_b_20.py` (14), `test_release_capture_139.py` (8), `test_release_stock_116.py` (8), `test_release_guards_116.py` (17) | pytest in `wbflows-api-1`, DB `wbf_a` | 47/47 pass |

## Gaps found in this flow
- **FLD-10-G1:** only admin can plan a release from the web. The plan action lives in W45, whose route needs `permit.manage` (`web/src/releases/routes.tsx:18-19`), and the action itself needs `schedule.manage` (`web/src/releases/plan/w-45-plan.test.tsx:15,176`; `backend/releases/views.py:146`). In the demo roles, regulatory has only the first and supervisor only the second (E4). Blocks integral test: no (plan as admin). Production: yes if the admin is not meant to plan field work. Destination: owner question; if a role change is decided, #431 checklist (roles matrix).
- **FLD-10-G2:** W46 has no dedicated test of its list and map (`W46Page.tsx`); only the code route has Vitest (3 tests). The list was proven by replay (E12). Blocks: no. Destination: #431 (a11y/visual pass of W46).
- **FLD-10-G3:** every release with real custody waits for a supervisor accept (`release_transit_review_required`, `backend/releases/stock.py:88-89`). Until then W46 does not list it (E9). This is the current rule, but it makes the supervisor a required step for every release. Blocks: no. Destination: owner question.
- **FLD-10-G4:** releasing a biological lot from the warehouse needs that day's condition readings (`condition_slot_missing`, E2). The #431 script must record W18 conditions first. Destination: #431.
- **Phone (NO VERIFICADO, #431):** P18/P19 rendering, sachet counter, the GPS fix inside a real polygon with ≤ 15 m accuracy, photo capture on the S24.

## Questions for the owner
- Who plans releases: admin only (today), the coordinator, or the supervisor? Today W45 needs `permit.manage` and the plan needs `schedule.manage`.
- Should every release keep the mandatory supervisor transit review, or only those outside a policy (for example transit time or temperature)?
