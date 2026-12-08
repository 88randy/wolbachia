# Flow REG-03: data-transfer authorizations (W59)

- **Roles:** regulatory (web W59 `/regulatory/data-transfers`, `transfer_authorization.read` / `.manage`); admin holds both. Supervisor has no access.
- **Goal:** record an explicit, bounded authorization for personal data (today only RFC) to leave the platform: recipient, purpose, center and optional exact quadrant, validity and a document reference. Revoke it with a reason; never edit or delete it. Exports (W57) and UIEB shipments (W38) must find a live authorization before they release an RFC.
- **Priority:** P2.
- **Status:** PARCIAL. Create, list, filters, detail and revoke are COMPLETO-RECORRIDO on the API (T1–T6); the screen has no Vitest (UI NO VERIFICADO). No consumer can use a grant today: W57 never sends `purpose` (REG-01-G1) and no profile holds `shipment.rfc_transfer`, which W38 requires (G2). Only one purpose and one field exist (G3).

## #120 transfer scope: what exists

| #120 item | Now | Evidence |
|---|---|---|
| `DataTransferAuthorization(fields, purpose, recipient, scope, validity)`, revoke | exists, immutable facts with author (`backend/privacy/models.py:10-50`), revoke appends `DataTransferRevocation` | T2, T5 |
| Path `/data-transfer-authorizations/` | exists as `/data-transfers/` (different path, same contract idea) | `backend/privacy/urls.py:23` |
| Export rechecks scope/purpose/recipient/fields at request and download | backend done (REG-01 table) | REG-01 E6–E8; `test_official_export_purpose_120.py` |
| Web export sends a purpose | FALTANTE | REG-01-G1 |
| Purposes and fields beyond `uieb_shipment` / `rfc` | FALTANTE: DB constraint allows only that pair (`models.py:38-41`) | T3 |
| Default-deny scope at center/quadrant | exists (`require_contexts`, `services.py:53,105`) | `test_shipment_privacy_118.py` |

## Diagram

```mermaid
sequenceDiagram
  actor R as Regulatory (W59)
  participant API as /api/v1/data-transfers/
  participant X as Consumers
  R->>API: GET ?search&status=active|scheduled|expired|revoked (cursor)
  R->>API: POST {recipient_institution, center_id, quadrant_id?, valid_from, valid_until, reference, fields:[rfc]}
  API-->>R: 201 status active|scheduled, purpose uieb_shipment
  R->>API: POST /{id}/revoke/ {reason >= 10 visible chars}
  API-->>R: 200 status revoked (first reason kept)
  X->>API: W57 export with recipient + purpose / W38 shipment (shipment.rfc_transfer)
  Note over X: today neither path can fire (REG-01-G1, G2)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W59 list | search institution/reference, status segmented filter | `GET /data-transfers/?cursor&search&status` (`reg-queries.ts:152-164`) | cursor page, newest first | 2 | COMPLETO-RECORRIDO API (T1, T4); UI NO VERIFICADO (G4) |
| 2 | W59 sheet | institution, center, optional quadrant (by name), dates (org-local whole days), reference | `POST /data-transfers/` (`use-transfer-form.ts:41-58`, always `fields: ["rfc"]`) | grant `active` or `scheduled` | 3 | COMPLETO-RECORRIDO API (T2, T3e) |
| 3 | W59 revoke dialog | reason, at least 10 characters | `POST /data-transfers/{id}/revoke/ {reason}` (`TransferRevokeDialog.tsx:24-26,42`) | `revoked`, `revoked_at`, reason | — | COMPLETO-RECORRIDO API (T5) |
| 4 | W57 / W38 | use the grant | see REG-01, LAB-06 | RFC released | — | FALTANTE in practice (G1, G2) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a7/reg_adm.py` (tag `WBF-a7-8eae77`), web session of `demo-regulatory` (scope all centers).

- **T0/T1:** regulatory sees 2 centers; `GET /data-transfers/` → 200, 0 rows before the replay.
- **T2:** create for `C-DEMO-01`, no quadrant, now−1 min → +30 days, reference `Oficio <tag>` → 201 `status active`, `purpose uieb_shipment`, `fields ["rfc"]`, `created_by_name` and `center_name` filled.
- **T3:** `fields ["rfc","name"]` → 400 `unsupported_transfer_fields`. `valid_until = valid_from` → 400 `invalid_interval`. Unknown center → 404 `not_found`. Blank reference → 400 `blank`. **T3e:** validity starting in 10 days → 201 `scheduled`.
- **T4:** `?search=<tag>&status=active` → the first grant; `scheduled` → the second; `revoked`, `expired` → none. `GET /data-transfers/{id}/` → 200 (endpoint not used by the web).
- **T5:** revoke with `short` → 400 `void_reason_too_short`; with a valid reason → 200 `revoked`, `revoked_at` set. Revoking again with another reason → 200, first reason kept (idempotent, `services.py:121-126`). The scheduled grant was revoked too.
- **T6:** `demo-admin` list → 200; `demo-supervisor` list and create → 403.
- RFC release through a grant was not replayed: no demo person has an RFC and the stack has no KMS key (REG-01-G3, PEO-02-G2).

## Lists, states and validations
- Status is derived, not stored: `active` (now within validity), `scheduled`, `expired`, `revoked` (`views.py:118-135`).
- Recipient 1–200, reference 1–1000 characters (trimmed); timezone-aware instants; `valid_until > valid_from` (DB check too). The web sends whole local days (`startOfDayInstant` / `endOfDayInstant`).
- Revocation reason: normalized, 10 visible to 1000 stored characters; no edit action anywhere.
- The web shows a generic failure for any error (`TransferCreateSheet.tsx:112`), not `invalid_interval` or `unsupported_transfer_fields`.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Grant revoked or expired during an export | RFC blank, `rfc_not_authorized` | REG-01; `test_official_exports_121.py` |
| Center out of the actor's scope | 403 / 404 (no existence leak) | `test_shipment_privacy_118.py` |
| Session expired | `reportSessionError`, nothing saved | `use-reg-action.ts:27-29` (code read) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Backend | `test_regulatory_screens.py::test_data_transfer_create_list_revoke` (+10), `test_shipment_privacy_118.py` (3) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | pass (part of a 171/171 run) |
| Backend | `test_official_export_purpose_120.py` (9) | same, run by REG-01 on `wbf_b` | 9/9 (REG-01) |
| Web | none for `web/src/regulatory/transfers/` | — | no tests (G4) |

## Gaps found in this flow
- **REG-03-G1:** W57 never sends `purpose`, so a grant never releases an RFC in a web export. Same as REG-01-G1 (`web/src/regulatory/exports/use-official-export.ts:52-58`). Blocks integral test: yes for "export with RFC". Production: yes. Destination: #120 (already a checklist item through REG-01).
- **REG-03-G2:** `shipment.rfc_transfer`, which `can_transfer_rfc` requires (`backend/privacy/selectors.py:12,26-28`), is in no default profile (only referenced in `selectors.py`). A UIEB shipment can therefore never carry an RFC, even with a live grant. Blocks: integral test no (RFC steps already blocked by KMS); production yes. Destination: #120 (checklist: decide which profile holds `shipment.rfc_transfer` and seed it).
- **REG-03-G3:** one purpose (`uieb_shipment`) and one field (`rfc`) are hard-wired by a DB constraint (`backend/privacy/models.py:38-41`). Blocks: no while RFC to UIEB is the only legal transfer. Destination: #120 (only if the owner names other purposes).
- **REG-03-G4:** no Vitest for W59 (create sheet, status filter, revoke dialog). Blocks: no. Destination: #431.
- **Data left on `wbflows`:** 2 authorizations `WBF-a7-8eae77 UIEB` (C-DEMO-01, revoked "Agreement ended …") and `WBF-a7-8eae77 future` (scheduled, revoked "Cleanup of replay …"), both by `demo-regulatory`.

## Questions for the owner
- Which profile may send RFC to UIEB in a shipment (`shipment.rfc_transfer`): regulatory, entomologist, or both?
- Are there purposes other than UIEB shipments (for example a health authority request) that must be authorized here?
