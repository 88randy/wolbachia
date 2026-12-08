# Flow REG-04: access log and export receipts (W60)

- **Roles:** regulatory and admin (`access_log.read`). Web W60 has two tabs, each with its own address: `/regulatory/access-log` (personal-data access receipts) and `/regulatory/access-log/export-receipts` (official export receipts).
- **Goal:** answer "who viewed or exported personal data, when, from where and what", read only, with filters; per `docs/web-screens.md` also an export of the log.
- **Priority:** P2.
- **Status:** PARCIAL. Both lists, their filters and cursor paging are COMPLETO-RECORRIDO on the API (L1–L5); the screen has no Vitest (UI NO VERIFICADO). The log only covers person-record actions (`user.*`): ARCO, transfer grants, portal/API-key reads and phone actions leave no access receipt (G1). No export of the log (G2). The web filter misses one action that exists (G3). The list answer has no `no-store` header (G4).

## Diagram

```mermaid
sequenceDiagram
  actor R as Regulatory / Admin (W60)
  participant API as /api/v1
  R->>API: tab 1: GET /access-log/?action&result&created_after&created_before (cursor)
  API-->>R: actor, action, target person, origin, result, center/quadrant, reason
  R->>API: tab 2: GET /export-log/?created_after&created_before (cursor)
  API-->>R: dataset, range, recipient, row_count, rfc_rows_released, actor
  Note over API: receipts are written by W49 actions (PEO-01/02) and W57 exports (REG-01)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W60 tab "access" | filter action, result, date range | `GET /access-log/?cursor&action&result&created_after&created_before` (`reg-queries.ts:197-215`) | receipts in the actor's center/quadrant scope (`scoped_access_log`, `backend/accounts/personnel_selectors.py:117-124`) | 2 | COMPLETO-RECORRIDO API (L1, L2); UI NO VERIFICADO (G5) |
| 2 | W60 tab "exports" | date range | `GET /export-log/?cursor&created_after&created_before` (`reg-queries.ts:218-229`) | one receipt per W57 export | — | COMPLETO-RECORRIDO API (L4) |
| 3 | W60 | export the log | none | — | — | FALTANTE (L3, G2) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a7/reg_adm.py`, web sessions. Read only.

- **L1:** `demo-regulatory` `GET /access-log/` → 200, 12 rows, no next page, no `Cache-Control` header. Row keys `action, actor_id, actor_name, center_id, created_at, id, origin, quadrant_id, reason, result, revision, target_id, target_name`. Actions present: `user.create`, `user.deactivate`, `user.temporary_password`, `user.update` (written by PEO-01/02 replays).
- **L2:** `action=user.reveal_rfc` → 0 (no RFC exists on the stack, PEO-02). `action=arco.resolve` → 400 `invalid_choice`. `created_after=2026-12-07T00:00:00Z&result=success` → 12. `action=user.temporary_password` → 5 rows; the web filter has no option for it (G3).
- **L3:** `GET /access-log/export/` → 404.
- **L4:** `GET /export-log/` → 200, 9 receipts today (REG-01 replays), keys `actor_name, created_at, dataset, date_from, date_to, id, recipient_institution, rfc_rows_released, row_count`; `created_after` filter works.
- **L5:** `demo-admin` both lists 200; `demo-supervisor` and `demo-coordinator` both 403.
- The ARCO and transfer writes of REG-02/REG-03 in the same run added no access-log row (G1).

## Lists, states and validations
- Cursor paging, 25 per page, server order `-created_at, -id`; no sorting; filters in the URL (`reg-queries.ts:20-31,97-120`).
- Unknown `action`/`result` values → 400 `invalid_choice`; dates are ISO instants.
- "From where" is only `origin` (`web`, `device`, `internal`); no IP or device id is stored (`backend/accounts/models.py:288-291`), by design ("never URLs or request bodies").
- Receipts are immutable (`ImmutableMixin`) and require a real actor (DB check).
- The export-receipts tab is organization-wide (no center scope), unlike the access tab.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Permission revoked | 403; route guard shows the no-permission state | L5; `regulatory/routes.tsx` |
| Bad filter value in a shared link | 400; the web only sends known values (`present()`, `reg-queries.ts:138-143`) | L2 |
| Session expired | session error handling of the shared list | code read |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Backend | `test_regulatory_screens.py::test_access_log_filters`, `::test_export_logs_access_and_blanks_rfc`; `test_accounts_b_02.py` (receipt before reveal, run by PEO-02) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | pass (part of a 171/171 run) |
| Web | none for `web/src/regulatory/access/` | — | no tests (G5) |

## Gaps found in this flow
- **REG-04-G1:** the access log records only `user.*` actions (`backend/accounts/models.py:280-286`). ARCO changes, transfer grants and revocations, API-key creation and use, device revokes and center changes go to their own tables or to `PlatformAuditEntry`, which W60 does not show. A regulator cannot answer "who did what with personal data" from one screen. Blocks: integral test no; production yes for an audit. Destination: #120 (checklist: W60 also lists ARCO transitions and transfer grant/revoke receipts).
- **REG-04-G2:** no export of the log (`/access-log/export/` → 404, L3), although W60 lists "filters + export". Blocks: no. Destination: #120 (checklist item) or backlog if the owner drops it.
- **REG-04-G3:** the W60 action filter lacks `user.temporary_password`, which has 5 rows (`web/src/regulatory/reg-queries.ts:98-108,192-198`). Blocks: no. Destination: #376 (i18n/baseline sweep) or backlog.
- **REG-04-G4:** `/access-log/` and `/export-log/` answers carry no `Cache-Control: no-store` (L1), unlike ARCO, transfers and retention (`never_cache`, `backend/privacy/views.py:94,274`; `backend/accounts/personnel_views.py:189`). Personal-data receipts can stay in a browser or proxy cache. Blocks: integral test no; production yes (low). Destination: #431 (security checklist).
- **REG-04-G5:** no Vitest for W60 (tabs, filters, empty state). Blocks: no. Destination: #431.
- **Data left on `wbflows`:** none (read only).

## Questions for the owner
- Should W60 show only personal-data access (today) or every sensitive action (ARCO, transfers, API keys, device revokes)?
- Is an export of the access log required for audits, and in which format?
