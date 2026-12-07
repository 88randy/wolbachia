# FLD-13: courier reports an incident from the phone (P23), the office handles it (W6 / W7)

- **Roles:** courier (mobile P23), supervisor (web W6 tray, W7 detail).
- **Goal:** an `incident.report` captured offline becomes an `I-` incident with an owner and a deadline. The office comments, the courier reads and replies from the phone, and the office closes the case with evidence.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path (replay R1–R9, W6/W7 Vitest green). P23 screens are COMPLETO-AUTO (node tests) and NOT VERIFIED on the device (#431).

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P23)
  participant M as Phone (SQLite outbox)
  participant API as POST /api/v1/field/sync/
  actor S as Supervisor (W6 / W7)
  C->>M: type (pinned version), description, photos (optional), Save
  M->>API: incident.report {type_id, description, evidence_ids} + shift_id
  API->>API: scope from the shift's motorcycle center; type version chain; evidence minimum
  API-->>M: accepted -> Incident I-xxxxxx (owner, deadline, notices)
  S->>API: GET /incidents/?kind=reported ... (W6), GET /incidents/{id}/ (W7)
  S->>API: POST /incidents/{id}/comments/ {expected_revision, text}
  C->>API: GET /incidents/mine/ (refresh), POST /incidents/{id}/read-cursor/
  C->>M: reply -> incident.comment {incident_id, text}
  M->>API: sync (no shift needed)
  S->>API: upload evidence, POST /incidents/{id}/close/ {expected_revision, reason, evidence_ids}
  C->>API: a later reply -> rejected incident_comment_closed
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P3 → P23 | courier opens P23; types come from the server | `GET /incident-types/` (mobile `use-type-picker.ts`) | pinned `current_version_id`, report/close evidence minimum | capture | COMPLETO-RECORRIDO (R1: 5 types, `report_evidence_min` 0, `close_evidence_min` 1) |
| 2 | P23 | pick type, describe, optional photos, Save | none (local) | draft + outbox row in one SQLite transaction; `manual_capture: true`; `scope` is never sent | sync | COMPLETO-AUTO (`m-12.test.ts` "M12 report saves offline atomically…"); screen NOT VERIFIED on device |
| 3 | (background) | outbox sends `incident.report` | `POST /field/sync/` | `apply_incident` (`backend/incidents/handlers.py:48-100`): scope from the shift's motorcycle center (`incidents/selectors.py:183-193`), Incident + timeline rev 1, owner and deadline from the type | W6 | COMPLETO-RECORRIDO (R1 `accepted`, I-000009, center of M-DEMO-02, deadline +15 min) |
| 4 | P23 thread | courier refreshes own feed | `GET /incidents/mine/` | own incidents only, with comments, `last_read_revision`, `receipts` | — | COMPLETO-RECORRIDO (R2) |
| 5 | W6 `/incidents` | supervisor finds it | `GET /incidents/?kind=reported&state=open&ordering=-created_at&page_size=25` | server paging; I-000009 on top | W7 | COMPLETO-RECORRIDO (R3, `incidents-query.ts:14-24`) |
| 6 | W7 `/incidents/I-000009` | open by human code | `GET /incidents/?kind=reported&code=I-000009&page_size=1`, then `GET /incidents/{id}/` | `action_permissions` all true, `close_evidence_min` 1, `linked_record` = source field event | comment | COMPLETO-RECORRIDO (R3, `incidents-query.ts:26-50`) |
| 7 | W7 | comment | `POST /incidents/{id}/comments/` | rev 2; stale revision → 409 `incident_conflict` (`blocked_by.reason: revision`) | phone | COMPLETO-RECORRIDO (R4) |
| 8 | P23 thread | courier reads, cursor advances | `GET /incidents/mine/`, `POST /incidents/{id}/read-cursor/` | comment with `author_display`; cursor 0 → 2 | reply | COMPLETO-RECORRIDO (R5) |
| 9 | P23 thread | courier replies | sync `incident.comment` (`checks_shift=False`, `incidents/apps.py:32-43`) | timeline rev 3 `comment` by the courier | close | COMPLETO-RECORRIDO (R6; W7 timeline lists report → comment → reply → close) |
| 10 | W7 | close with evidence and reason | `POST /field/uploads/` → `PUT …/content/` → `POST …/finalize/` (context `incident`), then `POST /incidents/{id}/close/` | rev 4 `closed`; closing again → 409 `terminal_state` | — | COMPLETO-RECORRIDO (R7) |
| 11 | P23 thread | courier replies to a closed case | sync `incident.comment` | rejected `incident_comment_closed` (`handlers.py:137-138`); the phone shows it (`IncidentPendingReply.tsx:11`) | — | COMPLETO-RECORRIDO (R8) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts: `fld13.py`, `fld13b.py`, `check.py`, `check5.py` (scratchpad `replay/b`, outside git).

- **R1:** `demo-courier-4` phone login; `shift.open` M-DEMO-02 → `accepted`. `incident.report` type `dog-aggression` (pinned version), no photos → `accepted`. The same UUID again → the same stored `accepted`.
- **R2:** `/incidents/mine/` returns I-000009 (`source_event` = the phone UUID, `state: open`, `severity: medium`, no comments).
- **R3:** `demo-supervisor-2` web session. W6 list → 6 open reported incidents, I-000009 first. W7 detail: owner assigned by the type, `close_evidence_min: 1`, `can_upload_evidence: true`.
- **R4:** comment → 200, rev 2. The same `expected_revision` again → 409 `incident_conflict`.
- **R5:** the courier feed shows the comment (`author_is_me: false`); read cursor → `{"last_read_revision": 2}`.
- **R6:** `incident.comment` → `accepted`; the W7 timeline has the courier's reply as rev 3.
- **R7:** web upload of a PNG (201 → PUT 204 → finalize `verified`); close → 200 rev 4 `closed`. An immediate second close got `429 incident_in_progress`, then 409 `terminal_state` once retried.
- **R8:** reply after close → `rejected incident_comment_closed`.
- **R9:** `demo-courier-5` replying on I-000009 → `rejected incident_inaccessible`, and it is not in that courier's `/incidents/mine/`. But the same courier gets **200** on `GET /incidents/{id}/`, and `demo-courier-6` gets 10 incidents from `GET /incidents/` (gap FLD-13-G1).

## Lists, states and validations
- **W6:** server-side paging (25). Server filters (`incidents_list`): `state`, `severity`, `type`, `type_id`, `owner`, `assigned_to_me`, `overdue`, `escalated`, `center`, `quadrant`, `motorcycle`, `origin`, `date_from/to`, `code`, `ordering`. Loading, empty and error states are covered by `web/src/incidents/incidents.test.tsx`.
- **W7:** commands carry `expected_revision`; a 409 refreshes the read. A close needs a reason within the void limits and at least `close_evidence_min` distinct verified evidence (`incident-command.ts:23-37`).
- **Phone:** type required; description required and ≤ 4000 characters; ≤ 100 photos (`mobile/src/features/incidents/domain.ts:17-24`). The server payload is strict (`incidents/payloads.py:18-27`). A reply must be non-blank and ≤ 4000 characters.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network | report and reply stay in the outbox; the UUID is kept across restart and a lost response | `m-12.test.ts` "#327 offline reply uses the existing outbox once…"; `sync-pass.test.ts` |
| Session expired | sync stops with `needsLogin`; events are kept | `sync-pass.test.ts` "keeps the events untouched and stops when the token expired while offline" |
| Scope or permission lost | the own-feed cache is hidden, captured evidence is kept | `m-12.test.ts` "#327 caches the complete own feed privately and hides it after scope loss" |
| Report without an open shift | P23 cannot save a report (an accident can, see FLD-14) | `m-12.test.ts` "M12 no operational shift is wire null for an accident and cannot authorize a report" |
| Report sent after the shift closed | `in_review captured_after_shift_close` | FLD-16 replay C3 |
| Concurrent incident operation | `429 incident_in_progress`; the web shows it as "rejected", not "retry" | R7; gap FLD-13-G2 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-12.test.ts`, `incident-domain.test.ts`, `incident-ui.test.ts`, `remote.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 26/26 pass |
| Web | `web/src/incidents/*.test.ts(x)` (part of the run of `src/incidents src/operations src/inventory/allocation`) | `cd web && npx vitest run src/incidents src/operations src/inventory/allocation` | 29 files, 162/162 pass |
| Backend | `test_incidents_b_06.py`, `test_incident_conversation_327.py` (+ the sync files of FLD-23) | `pytest <17 files>` in the wbflows api container, test DB `wbf_b` | 338/338 pass (17 min 49 s) |

Key backend tests: `test_incident_conversation_327.py::test_offline_reply_applies_once_across_replay_and_lost_response`, `::test_comments_and_read_cursor_only_advance_to_real_comments`, `::test_own_feed_pages_completely_and_isolates_user_scope_and_organization`.

## Gaps found in this flow
- **FLD-13-G1:** couriers hold `incident.read`, so they can list and read every incident of their center on the office endpoints. That includes other couriers' descriptions, timelines and evidence metadata (`backend/incidents/views.py:87-91`; R9). The phone only needs `/incidents/mine/`, and W6/W7 list SUP, COO, ADM only (`docs/web-screens.md:42-43`). Blocks the integral test: no. Production: yes (privacy). Destination: #431 (security journey) checklist item; owner question below.
- **FLD-13-G2:** `429 incident_in_progress` is mapped to "rejected" in the web (`web/src/incidents/incident-command.ts:76-80`). The user is told the command was refused when a retry would work. Blocks: no / no. Destination: backlog.
- **FLD-13-G3:** P23 rendering, camera, photo upload and TalkBack were not exercised on the S24. Blocks the integral test: yes (needs the phone). Destination: #431.
- **Note (stack):** `wbflows` runs no Celery beat (only `api`, `worker`, `web`, `redis`, `db`), so deadline escalation (`maintain_incidents`) and notice recovery were not replayed. Two `publish_incident_notices` tasks hit `IncidentInProgressError` and are only recovered by beat. NOT VERIFIED; for #431 run the full compose with beat.

## Questions for the owner
1. Should a courier be able to read other couriers' incidents of the same center (office API), or only their own (`/incidents/mine/`)?
