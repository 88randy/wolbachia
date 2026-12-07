# FLD-14: emergency or accident from the phone (P24), critical incident

- **Roles:** courier (mobile P24, also reachable from the lock screen and the P32 speed lock), supervisor and coordinator (in-app and email notice, W6 / W7, W30 when held).
- **Goal:** one tap records an `emergency.accident` (details optional). The server turns it into a critical incident of type `emergency-accident` and notifies supervisors by in-app notice and email. The phone offers the emergency and work numbers.
- **Priority:** P1 (safety).
- **Status:** PARCIAL. With an open shift the path is COMPLETO-RECORRIDO (A1–A6). Without an open shift the accident stays in review and cannot become an incident (FLD-14-G1). Phone screens and the dialer are COMPLETO-AUTO / NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P24)
  participant M as Phone (SQLite outbox)
  participant API as POST /api/v1/field/sync/
  participant N as Notices (in-app + email)
  actor S as Supervisor (W6 / W7 / W30)
  C->>M: "Accident" (no details needed), optional photo/GPS
  C->>C: call emergency_phone / work_phone (tel: E.164 from rules snapshot)
  M->>API: emergency.accident {description: "emergency.accident" marker | text, gps?, evidence_ids}
  alt shift open on the server
    API-->>M: accepted -> Incident (critical, emergency-accident, owner, 15 min deadline)
    API->>N: field.critical_event to supervisors and coordinator
    S->>API: W6 ?severity=critical, W7 detail (severity protected)
  else no shift (shift_id null)
    API-->>M: in_review incident_scope_unavailable
    API->>N: field.critical_event + field.event_in_review (link to the review item)
    S->>API: W30: accept / open incident both blocked (FLD-14-G1)
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P24 (or lock / P32 surface) | courier opens the emergency screen | none | emergency call reachable even locked or moving; work call only unlocked (`callAvailability`, `incidents/domain.ts:105-112`) | dial | COMPLETO-AUTO (`incident-domain.test.ts`, `incident-ui.test.ts` "Locked and moving surfaces expose only the emergency call…"); dialer NOT VERIFIED on device |
| 2 | P24 | dial | `tel:` + E.164 from `GET /field/rules/` → `contacts` | native dialer opens; nothing claims the call connected | — | COMPLETO-RECORRIDO for the data (rules carry `work_phone` and `emergency_phone`, demo test numbers); dialer NOT VERIFIED |
| 3 | P24 | Save the accident, with or without details | none (local) | detail-free capture sends the marker `emergency.accident` as description (`domain.ts:8,23`); GPS is preloaded only if already granted | sync | COMPLETO-AUTO (`m-12.test.ts` "M12 accident capture survives restart without details, GPS or files…") |
| 4 | (background) | outbox sends it | `POST /field/sync/` | `apply_incident` swaps in the active `emergency-accident` critical type (`incidents/handlers.py:70-78`) | W6 | COMPLETO-RECORRIDO (A1 `accepted`, I-000010, `severity: critical`) |
| 5 | (server) | notices | Celery `generate_field_event_notifications`, `send_critical_notification_email` | in-app `field.critical_event` + email to supervisors and coordinator | W6 | COMPLETO-RECORRIDO (A2 receipts: `in_app delivered`, `email sent`, roles supervisor/coordinator; A6) |
| 6 | W6 `?severity=critical&state=open` | supervisor sees it | `GET /incidents/?kind=reported&severity=critical&state=open` | critical case listed | W7 | COMPLETO-RECORRIDO (A4) |
| 7 | W7 | try to downgrade | `POST /incidents/{id}/change-severity/` | 409 `critical_type` (`is_severity_protected: true`) | close as FLD-13 | COMPLETO-RECORRIDO (A5) |
| 8 | P24 | accident with no open shift | sync with `shift_id: null` | `in_review incident_scope_unavailable` (`selectors.py:183-194` → `handlers.py:150-159`); W30 item with `can_accept: false` | W30 | PARCIAL (A3, A8, A9; gap G1) |
| 9 | P24 | accident with a shift the server does not have open | sync | `rejected shift_not_open` (`checks_shift` defaults to true for `emergency.accident`, `incidents/apps.py:44-52`) | — | COMPLETO-RECORRIDO (A3b), see G2 |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts: `fld14.py`, `fld14b.py`, `fld14c.py`, `fld14d.py`, `check2.py`, `check3.py`, `check4.py`.

- **A1:** `demo-courier-4` with an open shift; `emergency.accident` with description = marker, GPS, no photos → `accepted`.
- **A2:** `/incidents/mine/` → I-000010, type `emergency-accident`, `severity: critical`, `state: open`. Receipts: `in_app delivered` and `email sent` for supervisors and the coordinator, about 4 s after receipt.
- **A3:** `demo-courier-6` with no shift, `shift_id: null` → `in_review incident_scope_unavailable`.
- **A3b:** a shift UUID the server does not know → `rejected shift_not_open`.
- **A4:** `demo-supervisor-2` W6 critical filter → 1 row (I-000010). W7: owner assigned, deadline +15 min, `publication_state: outboxed`, `is_severity_protected: true`.
- **A5:** downgrade to `low` → 409 `incident_conflict` / `critical_type`. The first try got `429 incident_in_progress` (FLD-13-G2).
- **A6:** supervisor-2 notices: `field.critical_event` for the accepted accident with `params: {}` and `object_ref: null` (G3). `field.critical_event` + `field.event_in_review` with `review_item_id` for the held one.
- **A8:** W30 detail of the held accident: `evaluation.can_accept: false`, blockers `authority_history_unavailable`, `source_scope_unavailable`.
- **A9:** `POST /review-items/{id}/open-incident/` → 409 `review_blocked`, reason `incident_scope_unavailable`, `unblocked_by_role: admin`. No incident was created.

## Lists, states and validations
- W6 critical filter and W7 rules as in FLD-13. A critical type cannot be downgraded. A close needs `close_evidence_min` (1) verified evidence.
- Phone: an accident needs no type and no description (marker). With text: ≤ 4000 characters; ≤ 100 photos. GPS is optional and never waits for a fix (`m-12.test.ts` "M12 an unresolved optional GPS preload never blocks Save…").
- Server payload: `EmergencyAccidentPayload` (`incidents/payloads.py:42-49`), strict; `scope` and `resource_ref` are accepted but the phone sends neither.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network | accident kept in the outbox; the call button still works | `m-12.test.ts` accident journey; `sync-pass.test.ts` |
| Phone locked or moving | only the emergency call is offered; disabled with a reason when no number | `incident-ui.test.ts` |
| Numbers missing or invalid | buttons disabled with the reason; capture still works | `incident-domain.test.ts`; `incident-ui.test.ts` "P24 offers emergency then work calls…" |
| Old-shift draft | kept; the current shift can start a new accident | `incident-ui.test.ts` "P24 retains an old-shift draft…" |
| No open shift | held in review, cannot be accepted or opened as an incident | A3, A8, A9 (G1) |
| Shift unknown or closed on the server | `shift_not_open` (rejected) or `captured_after_shift_close` (review) | A3b; FLD-16 C3 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-12.test.ts`, `incident-domain.test.ts`, `incident-ui.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 24/24 pass |
| Web | `web/src/incidents/*.test.ts(x)` | `cd web && npx vitest run src/incidents src/operations src/inventory/allocation` | 162/162 pass (shared run) |
| Backend | `test_incidents_b_06.py` (`test_review_emergency_publishes_only_scoped_audit_and_unknown_scope_stays_pending` proves G1 is the designed behaviour), `test_notification_sync_49.py` | `pytest` in the wbflows api container, DB `wbf_b` | 338/338 pass (shared run) |

## Gaps found in this flow
- **FLD-14-G1:** an accident saved with no open shift (`shift_id` null, which P24 allows: `mobile/src/features/incidents/shift.ts:6-11`) never becomes an incident. The server cannot derive a scope (`backend/incidents/selectors.py:183-194`). W30 accept and open-incident are both blocked (A8, A9), and the hint says `unblocked_by_role: admin`, but no admin screen resolves it. The phone could send `scope.center_id` (the payload accepts it) and does not. Blocks the integral test: no (the tester opens a shift first). Production: yes (a real accident before shift open stays a notice only). Destination: new issue (safety fix, not covered by the open issues).
- **FLD-14-G2:** if the courier's shift is not open on the server (open rejected, or unknown id), the accident is rejected `shift_not_open`. The office only gets a generic `field.event_rejected` (A3b). Blocks: no / yes (safety). Destination: same new issue as G1.
- **FLD-14-G3:** the `field.critical_event` notice for an accepted accident has `params: {}` and `object_ref: null` (A6; producer `backend/notifications/field_events.py:110-125` only links review items). The supervisor cannot jump from the notice to I-000010. Blocks: no / no. Destination: backlog.
- **FLD-14-G4:** dialer, lock-screen surface, GPS preload and camera need the S24. Destination: #431.
- **Note (stack):** no Celery beat on `wbflows`: escalation of an unattended critical case was not replayed. NOT VERIFIED; #431.

## Questions for the owner
1. When a courier reports an accident before opening a shift, which center should own the case: the courier's home center, the last shift's center, or "unassigned" for the coordinator?
2. Should a critical accident ever be rejected for shift reasons, or always reach the office as an incident?
