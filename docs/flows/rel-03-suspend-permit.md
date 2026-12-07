# REL-03: suspend a release permit (W27), reaching phones and the inbox

- **Roles:** regulatory (`permit.suspend`, W27 `/releases/permits/<code>`); coordinator, supervisor, admin and every courier receive the notice; couriers see the block on the phone.
- **Goal:** the regulatory officer suspends a permit with a reason. From then on no release can be planned or recorded under it, the permit list and record show why, and people in scope are told.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path (S0–S14) with W27 Vitest green. Phone behaviour after suspension is COMPLETO-AUTO (mobile tests) and NOT VERIFIED on the device. Release capture itself is in [fld-10-record-release.md](fld-10-record-release.md); permit creation in [rel-02-permits.md](rel-02-permits.md).

## Diagram

```mermaid
sequenceDiagram
  actor R as Regulatory (W27)
  participant API as API
  participant W as Worker / notices
  participant P as Phone courier-6
  R->>API: POST /permits/{id}/suspend/ {reason, expected_revision}
  API->>API: PermitSuspension (permanent), revision+1, blocked_by [permit_suspended]
  API->>W: permit.suspended notices (coordinator, couriers, ...)
  P->>API: sync {cursor} -> 400 invalid_cursor
  P->>API: GET /field/bootstrap/ -> permit blocked_by, notification permit.suspended
  P->>API: release.record on the permit -> rejected release_permit_suspended (critical)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W27 record | open the permit | `GET /permits/{id}/` | `blocked_by []`, suspend enabled | suspend | COMPLETO-RECORRIDO (S0) |
| 2 | W27 suspend dialog | enter reason, confirm | `POST /permits/{id}/suspend/ {reason, expected_revision}` | 200, revision 2, `effective_from`, `notices[]` | list | COMPLETO-RECORRIDO (S4) + Vitest `w-27.test.tsx` "suspending needs a reason, sends the revision and keeps the reason on a 409" |
| 3 | W27 record / W44 list | see the block | `GET /permits/{id}/`, `GET /permits/` | `blocked_by [permit_suspended]`, suspension object; suspend control disabled with reason | — | COMPLETO-RECORRIDO (S6, S7) + Vitest "…a disabled suspend with its reason" |
| 4 | web inbox | notices | `GET /notifications/` | `permit.suspended {permit_id}`, `object_ref {kind permit, code}` for coordinator, supervisor, admin, regulatory | — | COMPLETO-RECORRIDO (S11) |
| 5 | phone | re-sync | `POST /field/sync/` → 400 `invalid_cursor`; `GET /field/bootstrap/` | permit `blocked_by [permit_suspended]`, notification `permit.suspended` | P19 | COMPLETO-RECORRIDO API (S8, S9); phone COMPLETO-AUTO (`release-domain`, `release-projections`, `notices-444`) |
| 6 | phone | record a release anyway (offline-captured) | `POST /field/events/` `release.record` | rejected `release_permit_suspended {severity critical}`; critical event + emails; supervisor gets `field.event_rejected` | W30 | COMPLETO-RECORRIDO (S12) |
| 7 | W45 / W27 | plan or version the suspended permit | `POST /permits/{id}/schedule/`, `POST /permits/{id}/versions/` | 409 `release_schedule_blocked`, 409 `permit_suspended` | — | COMPLETO-RECORRIDO (S13, S14) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `rel03.py` (scratchpad `replay/b2`). Permit `PERMIT-WBF-B08` (quadrant Q-MER-08, center C-DEMO-01), created for this run in REL-02 and touched only by `demo-courier-6` (and the mistaken plan for courier-1 that REL-04 moved away).

- **S1–S3:** reason shorter than 10 → 400 `void_reason_too_short {min 10}`; stale revision → 409 `permit_revision_conflict`; `demo-supervisor-2` → 403.
- **S4:** `demo-regulatory` suspend → **200** (not 201, `backend/releases/views.py:204`) in 0.55 s; revision 2; `notices: [{coordinator, delivery_unavailable, 4}, {courier, delivery_unavailable, 7}]`.
- **S5:** suspend again → 409 `permit_suspended`.
- **S8–S9:** courier-6 delta → 400 `invalid_cursor` (by design, `mobile/src/sync/sync-failure.ts:69` re-bootstraps); fresh bootstrap shows the block, the planned release task is still listed (1 task).
- **S10:** `demo-courier-1`, who has no task in Q-MER-08, also gets `permit.suspended`.
- **S12:** courier-6 `release.record` → rejected `release_permit_suspended` (suspension is checked first, `backend/releases/handlers.py:48-50`); worker logged three `send_critical_notification_email` at 22:19:37.
- **Beat:** the only background work seen was the worker sending the critical emails (S12); no beat job is tied to permits (`CELERY_BEAT_SCHEDULE` in `backend/config/settings/base.py`).
- **Data left changed:** `PERMIT-WBF-B08` is suspended **permanently** (no un-suspend: `backend/releases/services.py:208-232`); release task `378a7db1…` (`RP-Q-MER-08:release:2026-12-08`) stays pending for courier-6; one rejected `release.record` by courier-6 with its critical notices and emails.

## Lists, states and validations
- **Reason:** required, min 10 chars (shared void-reason rule). `expected_revision` required; stale → 409 and the dialog keeps the reason (Vitest).
- **Permission:** `permit.suspend` only; without it the control is hidden (Vitest "without permit.suspend the suspend control is not shown…").
- **Permanent:** after suspension, versions, planning and recording are refused; the record says who can unblock (`unblocked_by_role: admin`).
- **Phone:** cached suspension fails closed at the exact boundary (`release-domain` "cached permit expiry and suspension fail closed…"); an older delta cannot undo it (`release-projections`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two officers suspend at once | the second gets 409 `permit_revision_conflict` / `permit_suspended` | S2, S5; `test_permit_api_116.py` |
| Phone holds an old cursor | 400 `invalid_cursor`, phone re-bootstraps | S8; `sync-failure.ts:69` |
| Courier captured a release offline before learning of it | event rejected with a critical reason, visible in W30 | S12 |
| Email transport down | in-app notice still exists; email is a worker task | worker log S12 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/releases/permits/w-27.test.tsx` (8), `permit-pure.test.ts` (4) | `cd web && npx vitest run src/operations/reviews src/scheduling src/incidents src/releases` | 28 files, 144/144 pass (shared run) |
| Backend | `test_permit_api_116.py` (9), `test_release_hardening_343.py` (8), `test_releases_b_20.py` | pytest in `wbflows-api-1`, DB `wbf_b` | 229/229 pass (shared run) |
| Mobile | `release-domain` (13), `release-projections` (6), `notices-444` (8), `inbox-model` (4) | `cd mobile && node --experimental-strip-types --test test/<file>` | all pass |

## Gaps found in this flow
- **REL-03-G1:** the suspend response and W27 report every notice as `delivery_unavailable` (`backend/releases/producers.py:95`; `web/src/releases/permits/PermitNoticeTable.tsx:27`) although the in-app notices were delivered (S11). The officer is told nobody was reached. Blocks: no / yes (misleading in production). Destination: #431.
- **REL-03-G2:** recipients are everyone in scope with `field.bootstrap`, `release.read` or `permit.suspend` (`backend/releases/producers.py:79`), so every courier gets every suspension (S10). Destination: backlog, after the owner answers Q1.
- **REL-03-G3:** pending release tasks on the suspended permit are not cancelled; W26 and the phone still list them (S9). The courier only learns at capture time. Blocks: no / yes. Destination: owner Q2, then #431.
- **REL-03-G4:** the phone text for `permit.suspended` is generic ("A release permit was suspended.", `mobile/src/features/notifications/notice-codes.ts:36`) with no permit code. Destination: backlog.
- **REL-03-G5:** `unblocked_by_role: admin` is shown although suspension is permanent and nobody can lift it. Destination: backlog.
- **Phone (NO VERIFICADO, #431):** P19 blocked release and the P28 inbox notice on the S24.

## Questions for the owner
1. Should a suspension reach every courier, or only those with tasks or quadrants under the permit?
2. Should suspending a permit cancel (or flag) its pending release tasks?
3. Is a suspension really permanent, or should regulatory be able to lift it?
