# Flow PEO-02: person record, reveal RFC (W49)

- **Roles:** admin (web W49 `/settings/users/<id>`); supervisor "limited" per `docs/web-screens.md` (not implemented, G3).
- **Goal:** the admin opens a person's record, sees work data with the RFC masked, reveals it only through an explicit action that is logged before the value is returned and never cached, and runs the person actions (scope, temporary password, deactivate/reactivate, phone sign-out).
- **Priority:** P1.
- **Status:** PARCIAL. The record and its actions are COMPLETO-RECORRIDO. RFC storage and reveal are COMPLETO-AUTO only (mocked KMS): the stack has no KMS key, and the web cannot enter an RFC at all (G1, G2).

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W49)
  participant API as /api/v1
  participant KMS as AWS KMS (not configured locally)
  A->>API: GET /users/{id}/ (work data, has_rfc, revision)
  Note over A: RFC masked; "Show" only with user.reveal_rfc
  A->>API: POST /users/{id}/reveal-rfc/ (no body)
  API->>API: fresh permission + revision check under locks
  API->>KMS: decrypt data key
  API->>API: AccessLog receipt committed BEFORE the answer
  API-->>A: {rfc} + Cache-Control: no-store (kept in component state only)
  A->>API: GET /access-log/ (W60, REG-04)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W49 | open the record from W48 | `GET /users/{id}/` (`people-admin/users-query.ts:39-44`) | work data, status, deactivation reason, profiles | 2 | COMPLETO-RECORRIDO (R1) |
| 2 | W49 | RFC field: "not captured", or masked with "Show" if `user.reveal_rfc` (`RfcField.tsx:15-47`) | — | — | 3 | COMPLETO-RECORRIDO for "not captured" (R4); masked state NO VERIFICADO (no RFC can exist locally) |
| 3 | W49 | "Show" → value, "Hide" drops it | `POST /users/{id}/reveal-rfc/` (`use-rfc-reveal.ts:12-27`) | `{rfc}`, receipt in AccessLog, `no-store` | — | COMPLETO-AUTO (backend tests); live: 404 for a person without RFC (R4); no Vitest (G4) |
| 4 | (no screen) | capture or change the RFC | `PATCH /users/{id}/ {rfc, expected_revision}` | encrypted envelope + HMAC fingerprint | — | API reachable: 503 `rfc_key_unavailable` locally (R3); FALTANTE in the web (G1) |
| 5 | W49 actions | scope, temporary password, deactivate, reactivate | see PEO-01 | — | — | COMPLETO-RECORRIDO (PEO-01 R4–R7) |
| 6 | W49 | "Sign out on their phone" | `POST /users/{id}/revoke-device-sessions/` | see ACC-05 | — | COMPLETO-RECORRIDO (ACC-05 R10) |
| 7 | W60 | read the receipts | `GET /access-log/` (cursor paged) | actor, action, target, result | — | COMPLETO-RECORRIDO (R6) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a2/acc_peo.py` (run 3), test person `wbf-a2-410fab`.

- **R1:** `GET /users/{id}/` → 200, keys `center_id, deactivation_reason, display_name, has_rfc, id, is_active, membership_id, personnel_id, quadrant_id, revision, work_email, work_phone`. No RFC value or crypto metadata.
- **R2:** `PATCH /users/{id}/ {expected_revision, work_phone}` → 200, revision 4.
- **R3:** `PATCH /users/{id}/ {rfc: generic test RFC}` → 503 `rfc_key_unavailable`. `RFC_KMS_REGION`, `RFC_KMS_KEY_ID`, `RFC_KMS_HMAC_KEY_ID` are empty in `wbflows-api-1` (checked by presence only). RFC writes fail closed, as designed (`backend/accounts/README.md` "External key configuration").
- **R4:** `POST /users/{id}/reveal-rfc/` for a person without RFC → 404 `not_found`. `GET /users/?page_size=100` → 0 of 18 people have `has_rfc`.
- **R5:** `demo-supervisor` → `GET /users/{id}/` 403 `permission_denied`, `reveal-rfc` 403 `permission_denied`.
- **R6:** `GET /access-log/` → 200, row keys `action, actor_id, actor_name, center_id, created_at, id, origin, quadrant_id, reason, result, revision, target_id, target_name`. Receipts for the test person: `user.create`, `user.temporary_password` ×2, `user.update`, all `success`.

## Lists, states and validations
- RFC never appears in lists, details, logs or exports; `has_rfc` is the only signal (`personnel_serializers.py:19,40-41`).
- Reveal: its own permission `user.reveal_rfc` (admin only by default), 30/hour per user; RFC writes 10/hour (`THROTTLE_RFC_*`). Exhaustion → 429 with `Retry-After`.
- Same-organization duplicate RFC → `rfc: duplicate` only for someone who may reveal, else `rfc: rejected`, both with a receipt.
- The web keeps the value in component state only; "Hide" drops it; nothing in the query cache, storage or URL (`use-rfc-reveal.ts:9-11`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| KMS down or key missing | 503 `rfc_key_unavailable`, no plaintext, no success receipt | R3; `test_accounts_b_02.py::test_reveal_fails_closed_without_success_receipt` |
| Revision changed between decrypt and lock | refused, no plaintext | `test_accounts_b_02.py` |
| Outer transaction could roll back the receipt | refused | `test_accounts_b_02.py::test_reveal_refuses_an_outer_transaction_that_could_rollback_its_receipt` |
| Reveal failed on the web | "could not show" notice, value stays hidden | `RfcField.tsx:43-45` (code read) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Backend | `test_accounts_b_02.py` (16, incl. `test_reveal_requires_its_own_permission_and_commits_receipt_before_no_store_reply`, `test_duplicate_rfc_rejection_is_receipted_without_disclosing_to_work_editors`), `test_rfc_crypto.py` (5), `test_personnel_guards.py`, `test_personnel_throttles.py` | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (part of a 337/337 run) |
| Web | `src/people-admin/people-admin.test.tsx` (record, deactivation reason, reactivate; no RFC case) | `cd web && npx vitest run src/people-admin` | 10/10 pass |

## Gaps found in this flow
- **PEO-02-G1:** the RFC cannot be entered from the web. The create dialog has no RFC field and nothing calls `PATCH /users/{id}/` (`web/src/people-admin/people-requests.ts:6-15`; PEO-01-G2). In practice "Show" can never appear. Blocks integral test: yes if #431 includes the RFC reveal; production: yes. Destination: #120 (checklist: RFC capture/edit on W49 with the write throttle and duplicate messages).
- **PEO-02-G2:** RFC needs external KMS keys that no environment has yet. With blank settings every RFC write and reveal is 503 (R3). Blocks integral test: yes for RFC steps; production: yes. Destination: #18 (checklist: KMS keys, IAM identity and region in the deploy).
- **PEO-02-G3:** supervisors have no access to W49. `docs/web-screens.md` gives them "limited" access, but they hold only `user.operational_read`: `/users/{id}/` is 403 (R5) and the route needs `user.read`. Blocks: no. Destination: owner question, then backlog.
- **PEO-02-G4:** no Vitest covers RFC reveal/hide (`RfcField.tsx`) or the phone sign-out button. Blocks: no. Destination: #431.

## Questions for the owner
- What should a supervisor see of a person (W49 "limited")? Today they only get the operational list used by pickers.
- Must the RFC be captured at all for couriers in this phase, and by whom (admin on W49, or HR outside the system)?
