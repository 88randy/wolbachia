# Flow FLD-08: courier removes an ovitrap (P17), the supervisor resolves an unrecovered one in W33

- **Roles:** courier (mobile P17 via the point's lifecycle menu), supervisor (web W4 point page, W33 quadrant closure with `removal.resolve`, W30 for gated removals). Coordinator reads W33 but cannot resolve.
- **Goal:** the courier retires a trap (end of period, quadrant closed, resident request, supervisor instruction, other), says whether the trap was recovered and takes a photo. The server retires the trap and completes the point's scheduled remove task. An unrecovered removal stays open until a supervisor resolves it (written off or recovered later).
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for the server and web path. Mobile P17 is COMPLETO-AUTO (node tests) and NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P17)
  participant M as Phone (SQLite draft + outbox)
  participant API as API
  actor S as Supervisor (W4 / W33 / W30)
  C->>M: point -> Remove: reason (catalog removal-reason), recovered? yes/no, photo, confirm
  M->>API: upload photo, then sync ovitrap.remove {ovitrap_id, reason_code, other_text, evidence_ids, is_recovered}
  API->>API: trap in scope and active, reason active, GPS/speed gates, photo verified
  alt recovered
    API-->>M: accepted -> RemovalAttempt (recovered); trap retired; remove task completed
  else not recovered
    API-->>M: accepted -> RemovalAttempt (unrecovered) + OvitrapIncidentLink marker
    S->>API: GET /quadrants/{id}/closure/ (blocker removal_unrecovered)
    S->>API: POST /ovitrap-removals/{id}/resolve/ {expected_state, outcome, reason}
  else gate fires
    API-->>M: in_review (ovitrap_evidence_required, ovitrap_stale_identity…) -> W30, closure blocker removal_review_pending
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P17 (`features/ovitrap-lifecycle/P17Screen.tsx`, `LifecycleRecoveryPage.tsx`, `RemoveSheet.tsx`) | reason, recovered yes/no, photo, confirm | `GET /field/catalog/`, `/field/rules/`, `/me/` | draft; explicit recovery choice; "cannot be undone from the phone" warning | sync | COMPLETO-AUTO (`m-09.test.ts` "AC1: removal requires an explicit recovery choice; unconfirmed remains local and sends false", "AC2 regression: removal correction cannot restore occupancy over a later local placement"); NOT VERIFIED on device |
| 2 | (background) | photo upload + event | `/field/uploads/` ×3, sync `ovitrap.remove` | `RemovalAttempt` recovered (OVT-0119) or unrecovered + marker (OVT-0120) | W4 / W33 | COMPLETO-RECORRIDO (M3, M2) |
| 3 | W4 point page | supervisor reads the point | `GET /ovitraps/?point=…&status=all`, `GET /ovitraps/{id}/history/` | removed trap listed; history entry with `removal_id`, `recovery_state`, `incident_link` | — | COMPLETO-RECORRIDO (M6) + Vitest `src/quadrants/point` 10/10 |
| 4 | W33 `/quadrants/Q-MER-04/closure` | supervisor resolves an unrecovered removal | `GET /quadrants/{id}/closure/` (`web/src/operations/closure/closure-query.ts:10`), `POST /ovitrap-removals/{id}/resolve/` (`use-closure-commands.ts:50`) | `RemovalResolution` written_off; blocker gone on the next read | — | COMPLETO-RECORRIDO (M7) + Vitest `w-33-removals.test.tsx` 6/6, `w-33.test.tsx` 4/4 |
| 5 | (background) | phone gets the outcome | bootstrap / sync changes | trap `is_retired: true`; remove task completed (`emit_task_completion`) | P9/P10 | COMPLETO-RECORRIDO (M8) for retirement; task completion COMPLETO-AUTO (`test_quadrant_close_removal_443.py`) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a4/lc2.py`, `lc3.py`, `cleanup.py` (run 1 in `lc.py` is explained in [fld-06-replace-ovitrap.md](fld-06-replace-ovitrap.md)). Courier `demo-courier-3`, shift JOR-0273, points `Q-MER-04-B2-P10` / `-P11` created for this replay. The script waits 70 s before moving 145 m so the speed gate does not fire.

- **M1:** removal without photo → `in_review ovitrap_evidence_required`; `is_recovered: "true"` (string) → `rejected invalid_payload {is_recovered: invalid}`.
- **M2:** OVT-0120 placed on P11, then `ovitrap.remove` reason `resident-request`, `is_recovered: false`, photo → `accepted`. ORM read: `RemovalAttempt` `unrecovered` and an `OvitrapIncidentLink` marker. No incident was opened and no notification was sent.
- **M3:** OVT-0119 (the FLD-06 replacement on P10) removed `end-of-period`, recovered → `accepted`.
- **M4:** removing OVT-0119 again → `in_review ovitrap_stale_identity`.
- **M6:** `GET /ovitraps/?point=P11&status=all` → OVT-0120. Its history shows the `ovitrap.remove` entry with `effects {removal_id, recovery_state: unrecovered, incident_link}`.
- **M7:** `GET /quadrants/{Q-MER-04}/closure/` → 200 (unrecovered removals appear as `removal_unrecovered` blockers, `backend/geography/decisions/readiness.py:85-99`). Resolve with reason "corto" → 400 `void_reason_too_short {min_length: 10}`; `demo-coordinator` → 403; `demo-supervisor` `written_off` → 201; a second resolve → 409 `removal_state_conflict`.
- **M7b:** the two gated removals (M1, M4) appeared as `removal_review_pending` closure blockers for Q-MER-04 until they were voided in W30 (`cleanup.py`). Q-MER-04 still has 17 `removal_unconfirmed` blockers from the seed's active traps.
- **M8:** fresh phone bootstrap lists OVT-0119 and OVT-0120 with `is_retired: true`.

## Lists, states and validations
- **W33:** every blocker with its required action and typed target (W30 `?peek=`, W31 `?code=`, point page, incident); "Resolve" only with `removal.resolve`; reason ≥ 10 characters; a 409 refreshes readiness, nothing is replayed (`web/src/operations/closure/README.md`).
- **Phone validations:** reason from `removal-reason` (end-of-period, quadrant-closed, resident-request, supervisor-instruction, other); Other needs text; explicit recovered yes/no; photo required; an unrecovered answer shows "The office will look into this case".
- **Server validations:** as for replacement (`backend/ovitraps/lifecycle/services.py:94-127`); `is_recovered` strict boolean; resolution only once, only on an unrecovered, effective, not voided removal (`services.py:400-413`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network / cold restart | draft and interrupted send survive; retry sends the original UUID once | `m-09.test.ts` "AC3: cold SQLite reopen…" |
| Correction after removal | a void cannot restore the trap over a later placement | `m-09.test.ts` "AC2 regression…"; `_check_void_dependents` (`services.py:335-349`) |
| Two supervisors resolve at once | second gets 409 | M7; `test_removal_resolution_217.py` |
| Trap removed twice | in review, no second removal | M4 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-09.test.ts`, `lifecycle-contract.test.ts`, `lifecycle-projections.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 52/52 pass |
| Web | `src/operations/closure` (`w-33-removals.test.tsx` 6, `w-33.test.tsx` 4), `src/quadrants/point` (10) | `cd web && npx vitest run <paths>` | 20/20 pass |
| Backend | `test_removal_resolution_217.py` (21), `test_quadrant_close_removal_443.py` (11); `test_ovitraps_lifecycle_b_15.py` (59, FLD-07 run) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | 32/32 pass (part of a 263/263 run, 10 min 42 s) |

## Gaps found in this flow
- **FLD-08-G1:** an unrecovered removal outside a quadrant closure reaches nobody. The server only writes a `RemovalAttempt` and an `OvitrapIncidentLink` marker (`backend/ovitraps/lifecycle/services.py:166-180`); no incident is opened, no notification exists for it (`backend/notifications/operations.py` has none), and "Resolve" lives only in the W33 closure workspace (`web/src/operations/closure/use-closure-commands.ts:50`). The phone tells the courier "The office will look into this case". Blocks integral test: no. Production: yes for traceability of lost traps. Destination: owner question, then backlog.
- **FLD-08-G2:** a removal without a photo is not rejected; it waits `in_review ovitrap_evidence_required` and blocks the quadrant closure as `removal_review_pending` until voided (M1, M7b). Same pattern as FLD-07-G2. Blocks: no (the phone requires the photo). Destination: backlog.
- **Phone (NO VERIFICADO, #431):** P17 camera and GPS on the S24; the recovered/unrecovered sheet.

## Questions for the owner
- When a courier cannot recover a trap outside a quadrant closure, should the server open an incident (the marker already exists) or notify the supervisor, and where should it be resolved?

## Data left on `wbflows`
- OVT-0119 removed (recovered) on P10; OVT-0120 removed (unrecovered, resolved `written_off` by `demo-supervisor`) on P11, with its incident marker.
- Gated removal events voided in W30 (see FLD-06 "Data left").
