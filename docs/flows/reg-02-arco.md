# Flow REG-02: ARCO requests (W58)

- **Roles:** regulatory (web W58 `/regulatory/arco-requests`, `arco_request.read` / `arco_request.manage`); admin holds the same two codes. Supervisor and coordinator have no access.
- **Goal:** register an ARCO request (access, rectification, cancellation, opposition) with an opaque requester reference, track its legal deadline with a colored bar, take or assign it, start it, and close it as resolved or rejected with an answer.
- **Priority:** P2.
- **Status:** PARCIAL. Register, list, filters, start, take and resolve/reject are COMPLETO-RECORRIDO on the API (A1–A8). The screen has no Vitest, so the UI is NO VERIFICADO. What #120 asks beyond that is missing: the deadline uses 20 **calendar** days, not business days with the Mexican calendar (G1); there is no extension, no fulfilment clock and no reminders (G2); the row is edited in place with no history (G3).

## #120 ARCO scope: what exists

| #120 item | Now | Evidence |
|---|---|---|
| ARCO type, received date, owner, status, deadline | exists (`ArcoRequest`, `backend/privacy/models.py:54-81`) | A2, A3 |
| Response deadline 20 business days, Mexican calendar | FALTANTE: `due_on = received + 20 calendar days` (`backend/privacy/views.py:88-90,348`) | A2 (due 2026-12-27, a Sunday) |
| Fulfilment clock (15 days after communication) | FALTANTE: no field, no state | model |
| One justified extension per clock (`/extend/`) | FALTANTE | `backend/privacy/urls.py` (no route) |
| Reminders 10/5/1 days | FALTANTE: no notification code or beat task | `backend/notifications/codes.py` (no `arco.*`) |
| `/transition/` with reason and policy version | FALTANTE: `PATCH` (only `in_progress`, owner) and `/resolve/` instead | A5, A6 |
| Calendar/policy version on the request | FALTANTE | model |
| Auditable workflow (append-only decisions) | FALTANTE: status, owner and note overwrite the row (`views.py:365,379`); no AccessLog receipt | A9 |
| Web screen W58 with colored remaining time | exists (`web/src/regulatory/arco/*`) | code read; no Vitest (G5) |

## Diagram

```mermaid
sequenceDiagram
  actor R as Regulatory (W58)
  participant API as /api/v1/arco-requests/
  R->>API: GET ?search&status&request_type (cursor)
  R->>API: POST {request_type, requester_reference, owner_id?, received_on?}
  API-->>R: 201 due_on = received_on + 20 days, remaining_days
  R->>API: PATCH {status: in_progress} / {owner_id}
  R->>API: POST /{id}/resolve/ {outcome: resolved|rejected, resolution_note}
  API-->>R: 200 status closed, remaining_days null
  Note over API: closed rows refuse PATCH/resolve (400 already_closed)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W58 list | filter by status (segmented), type, search reference | `GET /arco-requests/?cursor&search&status&request_type` (`reg-queries.ts:166-195`) | cursor page, newest `received_on` first | 2 | COMPLETO-RECORRIDO API (A1, A4); UI NO VERIFICADO (G5) |
| 2 | W58 "Registrar solicitud" sheet | type, reference, "assign to me" switch | `POST /arco-requests/ {request_type, requester_reference, owner_id}` (`ArcoCreateSheet.tsx:31-42`) | received today (org time zone), due +20 calendar days | 3 | COMPLETO-RECORRIDO API (A2); the sheet cannot set `received_on` (G4) |
| 3 | W58 row menu | "Start" / "Take it" | `PATCH /arco-requests/{id}/ {status: in_progress}` or `{owner_id: me}` (`ArcoRowActions.tsx:24-44`) | status / owner overwritten | 4 | COMPLETO-RECORRIDO API (A5, A5d) |
| 4 | W58 resolve dialog | outcome + answer | `POST /arco-requests/{id}/resolve/ {outcome, resolution_note}` (`ArcoResolveDialog.tsx:27-29`) | `resolved`/`rejected`, `resolved_at`, bar shows "closed" | — | COMPLETO-RECORRIDO API (A6, A7c) |
| 5 | W58 bar | remaining days, tone by 7/3 days | `remaining_days` from the API (`ArcoDeadline.tsx`) | — | — | API value COMPLETO-RECORRIDO (A2, A3); UI NO VERIFICADO |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a7/reg_adm.py` (tag `WBF-a7-8eae77`), web sessions.

- **A1:** `demo-regulatory` `GET /arco-requests/` → 200, 0 rows before the replay; keys `next, previous, results` (cursor).
- **A2:** create `access` with `owner_id` = self → 201, `received_on 2026-12-07`, `due_on 2026-12-27` (20 calendar days, a Sunday), `remaining_days 20`. Under the lead's default (20 business days, weekends and federal holidays Dec 25 and Jan 1, counting from the next business day) the due date would be about 2027-01-06 [estimate].
- **A3:** create `rectification` with `received_on 2026-11-13` → `due_on 2026-12-03`, `remaining_days -4` (overdue). With business days and the Nov 16 holiday it would be about 2026-12-14 [estimate]. **A3b:** `received_on 2027-01-15` (future) → 201, `remaining_days 59`: a future receipt date is accepted (G4). **A3c:** unknown type and blank reference → 400 `invalid_choice`, `blank`.
- **A4:** `?search=<tag>&status=received&request_type=access` → only request 1; search alone → 3 rows ordered by `received_on` descending.
- **A5:** `PATCH {status: in_progress}` → 200. `{status: resolved}` → 400 `invalid_choice`. Unknown `owner_id` → 400 `owner_id invalid`. **A5d:** assign `demo-admin` → 200 (the PATCH answer has `owner_name: null`; the list shows "Ada Admin").
- **A6:** resolve with a blank note → 400 `blank`; with a note → 200 `resolved`, `resolved_at` set, `remaining_days null`.
- **A7:** resolve again → 400 `already_closed`; PATCH a closed request → 400 `already_closed` (a state conflict answered as 400, not 409). **A7c:** request 2 rejected → 200.
- **A8:** `demo-admin` list → 200 (3 rows); `demo-supervisor`, `demo-coordinator` → 403 `permission_denied`.
- **A9:** no AccessLog action exists for ARCO (`AccessLog.Action` has only `user.*`, `backend/accounts/models.py:280-286`); the changes leave no receipt.

## Lists, states and validations
- Cursor paging, page 25 (`reg-queries.ts:20-31`), server order `-received_on, -id`; no column sorting; filters in the URL.
- `requester_reference` 1–200 chars, an opaque reference (never the holder's name, `models.py:69`); `resolution_note` required, up to 4000 chars; `owner_id` must be a member of the organization.
- Closed rows show no actions (`ArcoRowActions.tsx:45`). The web shows a generic failure message for every error (`regulatory.common.failed`), not the field code.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Session expired during a command | `reportSessionError`, nothing changes | `use-reg-action.ts:27-29` (code read) |
| Two officers resolve at once | last write wins: no row lock or revision (`views.py:370-380`) | code read (G3) |
| Permission revoked | 403 on the next call; the route guard hides W58 | A8; `routes.tsx` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Backend | `test_regulatory_screens.py` (11, incl. `test_arco_register_track_resolve`, `test_other_organization_is_isolated`) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | pass (part of a 171/171 run) |
| Web | none for `web/src/regulatory/arco/` | — | no tests (G5) |

## Gaps found in this flow
- **REG-02-G1:** the deadline is 20 calendar days (`backend/privacy/views.py:88-90,348`); the web bar repeats `LEGAL_DAYS = 20` (`web/src/regulatory/arco/ArcoDeadline.tsx:7`). No Mexican business-day calendar exists in the backend. Blocks integral test: no. Production: yes (legal deadline shown wrong; today it is always earlier than the business-day date). Destination: #120 (checklist: business-day calendar with Mexican holidays, `due_on` from it, the bar reads the server's legal days).
- **REG-02-G2:** no fulfilment clock, no justified extension, no 10/5/1 reminders (no route, no notification code, no beat task). Blocks: integral test no; production yes. Destination: #120 (already in its scope; add "reminders as notifications to the owner").
- **REG-02-G3:** status, owner and answer overwrite the row; no history, no AccessLog receipt, no revision check (`views.py:354-380`). Conflicts with "Nada se borra / registros inmutables". Blocks: integral test no; production yes (no audit trail of a legal process). Destination: #120 (checklist: append-only ARCO transitions with actor and reason; 409 on closed requests).
- **REG-02-G4:** the web cannot enter the date the request was actually received (`ArcoCreateSheet.tsx:34-40`), while the API accepts any date, including a future one (A3b; `serializers.py:123`). Blocks: no. Destination: #120 (checklist: received date in the sheet, not in the future).
- **REG-02-G5:** no Vitest for W58 (create, start, take, resolve, deadline bar). Blocks integral test: no. Destination: #431.
- **REG-02-G6:** create and PATCH answers return `owner_name: null` (annotation only on the list, A2/A5d); the list refetch hides it. Blocks: no. Destination: backlog.
- **Data left on `wbflows`:** 3 ARCO requests `WBF-a7-8eae77-1` (resolved, owner Regina Cervera Ortiz), `-2` (rejected, owner Ada Admin, received 2026-11-13), `-3` (received, received_on 2027-01-15).

## Questions for the owner
- Confirm the ARCO deadline rule: 20 business days with the federal holidays only, or the INAI/administrative calendar (which adds vacation periods)? From which day does the count start?
- Who may own an ARCO request: only regulatory, or also admin? Should reminders go to the owner only or to all regulatory users?
