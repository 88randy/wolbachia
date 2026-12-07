# FLD-17: validate a shift in W29; observation and reply on the phone

- **Roles:** supervisor (web W29 shift record; W30 to clear held captures), courier (mobile P28 inbox → notice detail → shift reply).
- **Goal:** the supervisor reviews a closed shift. "Observe" sends it back to the courier with a reason; the courier answers from the phone; the supervisor approves. Every decision is an immutable, revisioned audit.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path (V1–V12). Phone reply screen is COMPLETO-AUTO for the event shape only; rendering NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor S as Supervisor (W29)
  participant API as API
  participant M as Phone (P28 inbox)
  actor C as Courier
  S->>API: GET /shifts/?status=closed (list), GET /shifts/{id}/ (validation.blockers)
  alt blockers (held captures)
    S->>API: W30 resolve review items (accept / void)
  end
  S->>API: POST /shifts/{id}/observe/ {reason, expected_revision}
  API-->>M: notice shift.observed {shift_id, decision_id} (bootstrap / sync changes)
  C->>M: open notice -> ShiftReplyScreen, write note
  M->>API: shift.observation_reply {decision_id, note} (shift_id = closed shift)
  API-->>S: notice shift.reply_received; validation.courier_state = reply_received
  S->>API: POST /shifts/{id}/approve/ {reason, expected_revision}
  API-->>M: notice shift.approved
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W29 list `/operations/shifts` | supervisor filters closed shifts | `GET /shifts/?status=closed&…` | server list; filters `center`, `courier`, `quadrant`, `status`, `date_from/to` | record | COMPLETO-RECORRIDO (V1: 271 closed, JOR-0272 first) |
| 2 | W29 record `/operations/shifts/JOR-0272` | read summary and blockers | `GET /shifts/{id}/` (`shifts-query.ts:22`), `GET /shifts/{id}/work-summary/`, `GET /shifts/{id}/track/` | `validation.blockers: ["unresolved_shift_review"]` from the after-close capture (FLD-16 C3) | W30 | COMPLETO-RECORRIDO (V2, V3b) |
| 3 | W29 | approve while blocked | `POST /shifts/{id}/approve/` | 409 `review_blocked`, reason `unresolved_shift_review` | W30 | COMPLETO-RECORRIDO (V3); hint role wrong (G1) |
| 4 | W30 | void the held capture | `POST /review-items/{id}/void/` | blockers become `[]` | observe | COMPLETO-RECORRIDO (V4, V5) |
| 5 | W29 | Observe with reason | `POST /shifts/{id}/observe/` (`use-shift-decision.ts:38-46`) | decision rev 1 `observe`; stale revision → 409 `review_conflict` | phone | COMPLETO-RECORRIDO (V6, V6b) |
| 6 | P28 inbox | notice arrives | bootstrap / sync `notifications` | `shift.observed {shift_id, decision_id}` with `object_ref` JOR-0272 | reply | COMPLETO-RECORRIDO (V7); inbox model COMPLETO-AUTO (`notices-444.test.ts` "an observed shift opens the reply screen…") |
| 7 | ShiftReplyScreen | courier writes a note (≤ 500) and sends | sync `shift.observation_reply` (`shift-reply/reply-event.ts:18-38`) | `accepted`; same UUID again → same result | W29 | COMPLETO-RECORRIDO (V8, V8b); screen NOT VERIFIED on device |
| 8 | W29 | sees the reply | `GET /shifts/{id}/`, notices | `courier_state: reply_received`; supervisor notice `shift.reply_received` | approve | COMPLETO-RECORRIDO (V9, V9b) |
| 9 | W29 | Approve with reason | `POST /shifts/{id}/approve/` | decision rev 2 `approve`, `approval_current: true`; courier gets `shift.approved` | — | COMPLETO-RECORRIDO (V10, V11, `check.py`) |
| 10 | ShiftReplyScreen | late reply after approval | sync | rejected `observation_superseded` | — | COMPLETO-RECORRIDO (V12) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script: `fld17.py <shift_id>` on JOR-0272 (closed in FLD-16), plus `check.py`.

- **V1–V3:** `demo-supervisor-2`. Detail `validation {revision 0, blockers [unresolved_shift_review]}`. Approve → 409 `review_blocked`. Work summary lists the shift's incidents I-000009 and I-000010.
- **V4–V5:** the `captured_after_shift_close` item voided in W30 (201, terminal) → blockers `[]`.
- **V6:** observe → 201 decision `3731360c…` rev 1. The same revision again → 409 `review_conflict`.
- **V7:** `demo-courier-4` bootstrap → `shift.observed` with `decision_id` and `object_ref {kind: shift, code: JOR-0272}`.
- **V8:** `shift.observation_reply` → `accepted`; resend → same.
- **V9:** `courier_state: reply_received`; supervisor-2 has `shift.reply_received`.
- **V10–V11:** approve (rev 1 → 2) → 201; `approval_current: true`. The courier bootstrap then has `shift.approved`.
- **V12:** a new reply to the old observation → `rejected observation_superseded`.

## Lists, states and validations
- **W29:** decisions need a reason (void limits) and the revision the supervisor reviewed; 409 → "conflict" message, 400 → "invalid", 403/404 → "denied" (`use-shift-decision.ts:15-22`). Blockers disable Approve; Observe stays possible on a closed shift (`web/src/operations/README.md:26-31`). An open shift can be neither approved nor observed (`test_shift_validation_b_17.py::test_open_shift_cannot_be_approved_or_observed`).
- **Phone:** the reply needs a non-blank note ≤ 500 characters (`reply-event.ts:4-12`). The server accepts a note or evidence (`shifts/payloads.py:76-87`).
- **State machine:** observed → replied → approved, or re-observed (`test_shift_observation_444.py::test_state_machine_observed_replied_approved_or_reobserved`). A later capture invalidates an approval (`test_shift_validation_b_17.py::test_closed_approval_is_an_audit_and_later_captured_source_invalidates_it`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network | the reply stays in the outbox with a stable id | `notices-444.test.ts` "the reply is a closed-shift event…queued with a stable id"; `sync-pass.test.ts` |
| Two supervisors decide at once | the second gets 409 `review_conflict` | V6b; `test_shift_validation_b_17.py::test_observation_is_one_real_courier_change_and_stale_retry_is_conflict` |
| Reply to a superseded or unknown decision | rejected `observation_superseded` | V12; `test_shift_observation_444.py::test_reply_to_an_approval_or_an_unknown_decision_is_not_observed` |
| Another courier replies | rejected, nothing leaks | `test_shift_observation_444.py::test_a_foreign_courier_cannot_reply_and_nothing_leaks` |
| Supervisor loses scope | shift hidden from list and bootstrap | `test_shift_validation_b_17.py::test_every_shift_subject_is_filtered_before_limit_and_bootstrap_after_scope_loss` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `notices-444.test.ts`, `inbox-model.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 12/12 pass |
| Web | `web/src/operations/W29Page.test.tsx`, `shift-validation.test.ts`, `ShiftWorkSummary.test.tsx`, `shift-code-route.test.tsx` | `cd web && npx vitest run src/incidents src/operations src/inventory/allocation` | 162/162 pass (shared run) |
| Backend | `test_shift_validation_b_17.py`, `test_shift_observation_444.py`, `test_shift_api.py` | `pytest` in the wbflows api container, DB `wbf_b` | 338/338 pass (shared run) |

## Gaps found in this flow
- **FLD-17-G1:** blocked decisions always say `unblocked_by_role: "admin"` (`backend/reviews/exceptions.py:22`). The supervisor clears `unresolved_shift_review` in W30 (V3–V5), so the hint misleads. Blocks: no / no. Destination: backlog.
- **FLD-17-G2:** the phone reply sends only a note (`mobile/src/features/shift-reply/reply-event.ts:37`). The server accepts `evidence_ids` (`backend/shifts/payloads.py:84-86`; `test_reply_with_only_evidence_is_accepted`), so a courier cannot attach a photo to explain. Blocks: no / no. Destination: backlog.
- **FLD-17-G3:** no mobile UI test renders `ShiftReplyScreen` / `NoticeDetailScreen`; rendering, keyboard and TalkBack need the S24. Destination: #431.
