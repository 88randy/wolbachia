# SUP-07: incident tray and detail (W6, W7): escalate, reassign, change severity, close with evidence, void

- **Roles:** supervisor and coordinator (W6 `/incidents`, W7 `/incidents/I-xxxxxx`; `incident.read/create/close/reassign`), admin as terminal owner; system (Celery beat `maintain_incidents`, every minute) escalates overdue cases. Couriers create most incidents ([fld-13-phone-incident.md](fld-13-phone-incident.md), [fld-14-emergency.md](fld-14-emergency.md)).
- **Goal:** the office sees open incidents with owner, deadline and stage; an overdue case escalates by itself to the next owner of the type's chain; the owner can reassign, change severity, comment and close with the evidence the type requires; a case opened by mistake is voided with a reason.
- **Priority:** P1.
- **Status:** PARCIAL. W6 filters, W7 reassign, change severity, close with evidence, void and the automatic escalation are COMPLETO-RECORRIDO (T1–T11, E1–E5; beat observed). The escalation notice never reaches anybody's notification panel (SUP-07-G1). Comment / reply / close from the courier side is already in FLD-13 and is not repeated.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P23)
  participant API as API
  participant B as Celery beat (maintain_incidents, * * * * *)
  actor S as Supervisor (W6 / W7)
  actor K as Coordinator
  C->>API: incident.report -> Incident stage 0, owner = type supervisor, deadline = +supervisor_sla
  S->>API: GET /incidents/?kind=reported&state=open... (W6), GET /incidents/{id}/ (W7)
  opt deadline passes, case still open
    B->>API: escalate(): stage 1, owner = type coordinator, deadline = +coordinator_sla
    API->>API: IncidentNoticeIntent incident.escalate (not delivered, G1)
  end
  S->>API: GET /incidents/{id}/owner-options/ ; POST /reassign/ {owner_id, expected_revision}
  S->>API: POST /change-severity/ {severity, expected_revision}
  S->>API: upload evidence; POST /close/ {reason, evidence_ids, expected_revision}
  S->>API: POST /void/ {reason, expected_revision} (only revision 1, no escalation, no blockers)
  K->>API: W6 / W7 with the same actions
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | phone | courier reports (FLD-13) | sync `incident.report` | I-000011 stage 0, owner supervisor, deadline +15 min (`supervisor_sla_seconds 900`) | W6 | COMPLETO-RECORRIDO (S1) |
| 2 | W6 tray | counts "Mine / My zone / Overdue / Closed", filters, sort | `GET /incidents/?kind=reported&…` (`incidents-query.ts:14-24`; counts `IncidentCounts.tsx:10-28`) | server filters `state, severity, type (uuid), origin, assigned_to_me, overdue, escalated, code, center, quadrant`; ordering `-severity`, `deadline` | W7 | COMPLETO-RECORRIDO (T2) + Vitest `incidents.test.tsx` "every header count opens its server filtered list…", "keeps URL filters and supported sorting on the server" |
| 3 | (system) | deadline passes | beat `maintain_incidents` (`backend/config/settings/base.py:445-447`, `incidents/services.py:332-380`) | at 22:22:00 (deadline 22:21:50): rev 2 `escalate` by `system`, stage 1, owner = coordinator, new deadline +30 min | W6 | COMPLETO-RECORRIDO (E1, E2: `?escalated=true` lists it); W6 shows the "escalated" state (`incident-state.ts:5-8`) |
| 4 | (system) | escalation notice | `incidents/notices.py:153-177` | only an `IncidentNoticeIntent` row; no `Notification` for the supervisor or coordinator | — | ROTO (E3, SUP-07-G1) |
| 5 | W7 `/incidents/I-000012` | reassign to another eligible owner | `GET /incidents/{id}/owner-options/` → `POST /incidents/{id}/reassign/ {owner_id: membership_id, expected_revision}` (`incident-command.ts:56-57`) | rev 2 `reassign`; deadline and stage unchanged | severity | COMPLETO-RECORRIDO (T4, T5) + Vitest "reassigns only to an eligible membership and changes severity with the current revision" |
| 6 | W7 | change severity low → high | `POST /incidents/{id}/change-severity/ {severity, expected_revision}` | rev 3; deadline unchanged; `emergency-accident` stays critical (protected) | close | COMPLETO-RECORRIDO (T6) |
| 7 | W7 | close without evidence | `POST /incidents/{id}/close/` | 409 `incident_evidence_not_ready` (type needs 1) | upload | COMPLETO-RECORRIDO (T7) + Vitest "cannot submit close until verified evidence satisfies the type" |
| 8 | W7 | upload a photo, close | `POST /field/uploads/` → `PUT …/content/` → `POST …/finalize/` (context `incident`), `POST /incidents/{id}/close/` | rev 4 `closed`; any later command → 409 `terminal_state` | — | COMPLETO-RECORRIDO (T8, T8b, T8c; E5 closes the escalated case) |
| 9 | W7 | void a case reported by mistake | `POST /incidents/{id}/void/ {reason, expected_revision}` | rev 2 `voided`; W6 `state=voided` lists it; courier's feed shows `voided` | — | COMPLETO-RECORRIDO (T9, T9b, T11) |
| 10 | W7 | void an escalated case | same | 409 `incident_dependents` | close | COMPLETO-RECORRIDO (E4) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07; Celery beat running)

Scripts `sup07a.py` … `sup07d.py` (scratchpad `replay/b2`). Couriers `demo-courier-5` (shift JOR-0275) and `demo-courier-6` (shift JOR-0274); supervisor `demo-supervisor-2`.

- **Beat:** the first `maintain_incidents` run after beat started (22:03) returned `transitions 6, publications 21`: six seed incidents past their deadline went to stage 1 at once. Later runs returned 0 until our case was due.
- **S1:** courier-5 `incident.report` (`dog-aggression`) → `accepted`, I-000011, stage 0, owner "Sergio Alberto Medina Cetina" (demo-supervisor), deadline 22:21:50.
- **E1:** the beat run at 22:22:00 → `transitions 1, publications 1`. I-000011 timeline: rev 1 `report` (human, 22:06:51), rev 2 `escalate` (system, 22:22:00); owner "Cora Escalante Báez" (coordinator), deadline 22:52:00.
- **E2:** `?escalated=true&state=open` → 7 (6 seed + I-000011).
- **E3:** `/notifications/` of demo-coordinator, demo-supervisor and demo-supervisor-2 has no `incident.*` notice for I-000011; the database holds `IncidentNoticeIntent incident.escalate` (22:22:00) and four `incident.close` intents (22:22:23) that nobody reads.
- **T1:** courier-6 reports two cases → I-000012 (`access-denied`, low), I-000013 (`other`).
- **T2:** `state=open` 9; `severity=low` 4; `assigned_to_me=true` 0 (the type owner is demo-supervisor, not supervisor-2); `type=access-denied` → 400 (needs the type UUID: `type=<uuid>` → 3); `origin=field` → 400 (`origin=field_event` → 4); `state=all` → 400 (the UI sends no state for "All"); `state=voided` 0 before T9.
- **T4–T5:** 4 owner options (`membership_id`, `label`); a `reason` field in reassign → 400 `unknown_field`; reassign to "Ada Admin" → 200 rev 2, deadline unchanged.
- **T6:** severity low → high → 200 rev 3.
- **T7–T8:** close without evidence → 409 `incident_evidence_not_ready`; PNG upload (201 → 204 → `verified`) and close → 200 rev 4. Reassign after close → 409 `terminal_state`.
- **T9:** void with `short` → 400 `void_reason_too_short`; valid → 200 rev 2 `voided`.
- **T10:** `demo-coordinator` W6 → 200 (7 open); `demo-warehouse` → 403.
- **E4–E5:** void I-000011 (escalated) → 409 `incident_dependents`; close with evidence → 200.
- **Data left changed:** I-000011 and I-000012 closed, I-000013 voided, three verified uploads; shifts JOR-0275 (courier-5, M-DEMO-04) and JOR-0274 (courier-6) still open.

## Lists, states and validations
- **W6:** server paging 25; "Open" is the visible default, "All" removes the state predicate, "Voided" is its own state; voided rows show reason and author (Vitest "marks voided rows with the retained reason and author"). Critical priority comes from the backend. No "Escalated" count or filter chip in the UI, although the API has `escalated` (SUP-07-G3).
- **W7:** every command carries `expected_revision`; 409 keeps the text and blocks further commands until an explicit refresh. Close needs a reason within the void limits and `close_evidence_min` distinct verified evidence. Void only at revision 1 with no escalation and no blockers (`incidents/services.py:304-310`). Reassign and severity take no reason (strict payload).
- **Escalation policy:** stage 0 supervisor → stage 1 coordinator → stage 2 terminal (admin), skipping unavailable intermediate owners; at stage 2 a reminder every rolling hour (`incidents/policy.py`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two people act on the same case | the second gets 409; winner kept | `test_incidents_b_06.py::test_close_reassign_contender_rolls_back_then_stale_revision_preserves_winner` |
| Escalation and a user command at the same time | one transition, no duplicate receipt or notice | `test_incidents_b_06.py::test_concurrent_escalation_and_lost_callback_retry_do_not_duplicate_receipt_or_notice` |
| Concurrent command in flight | `429 incident_in_progress`, shown as "rejected" by the web | FLD-13-G2 |
| Evidence upload fails or is pending | close stays disabled; pending UUIDs never count | Vitest `incident-command.test.ts` "duplicate, redacted and pending evidence cannot satisfy closure requirements" |
| Refresh fails with drafts open | drafts and the selected file are kept | Vitest "keeps in-memory drafts and evidence after a failed refresh until retry succeeds" |
| No terminal owner configured | escalation refuses (`IncidentConfigurationUnavailableError`) | `test_incidents_b_06.py::test_a_chain_without_an_eligible_terminal_is_unusable` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/incidents/incidents.test.tsx`, `incident-command.test.ts`, `incident-evidence.test.ts`, `incident-session.test.tsx`, `linked-record.test.tsx`, `quick-view.test.tsx` | `cd web && npx vitest run src/operations/reviews src/scheduling src/incidents src/releases` | 28 files, 144/144 pass (shared run) |
| Backend | `test_incidents_b_06.py` (20) | pytest in `wbflows-api-1`, DB `wbf_b` | 229/229 pass (shared run) |

## Gaps found in this flow
- **SUP-07-G1:** incident notices are never delivered. `publish()` only writes `IncidentNoticeIntent` rows (`backend/incidents/notices.py:169-177`) and no code reads that model (grep: only `incidents/models.py:241` and `notices.py`). The codes `incident.created/comment/reassigned/severity_changed/closed/escalated` exist in `notifications/codes.py:11-16`, but only the demo seed writes such notifications (`organizations/demo_seed/flows.py:245-275`). So "escalated to coordinator" (`docs/web-screens.md:42`) reaches nobody's panel (E3). Blocks integral test: yes (escalation notice step). Production: yes. Destination: new issue (missing delivery bridge for an existing producer) or #431 checklist; lead decides.
- **SUP-07-G2:** the first beat run after a pause escalates every overdue case at once (6 seed incidents at 22:03). Expected behaviour, but the #431 tester will see a burst. Destination: #431 (script note).
- **SUP-07-G3:** W6 has no "Escalated" count or filter (`web/src/incidents/IncidentCounts.tsx:10-28`), only a state badge per row, though the API supports `escalated=true`. Blocks: no / no. Destination: backlog.
- **SUP-07-G4:** no manual "Escalate" action: escalation is only by deadline. `docs/web-screens.md:43` lists "escalated" as a W7 state, not an action, so this matches the spec. Note only.
- **SUP-07-G5:** reassign does not restart the deadline (T5: deadline unchanged), so a case handed over late can escalate minutes later. Blocks: no. Destination: owner question.

## Questions for the owner
1. When a case is reassigned by hand, should the new owner get a fresh deadline?
2. Who must receive "escalated" notices: the new owner only, or also the previous owner and every supervisor of the center?
