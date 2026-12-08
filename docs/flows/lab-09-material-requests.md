# Flow LAB-09: third-party material requests (W41)

- **Roles:**
  - read: entomologist and admin (`material_request.read`, W41 `/lab/material-requests`);
  - spec also names regulatory (`docs/web-screens.md:77`), who gets 403;
  - writes need `material_request.create|notify|deliver|void`, which no profile holds (G1).
- **Goal:** an external institution asks for biological material. The lab registers the request (lot, place, quantity, recipient), records the CENAPRECE notification (date, folio, document), and only then records the delivery with a signature, which debits the stock. A request can be voided with a reason.
- **Priority:** P3.
- **Status:** FALTANTE. Only the read side exists: the W41 list (empty on the demo) and its API are COMPLETO-RECORRIDO. W41 has no create, notification, delivery or void, and nobody can hold the write codes, so the API refuses every write with 403. The domain service (notification gate before delivery, signed debit, replay, void) is COMPLETO-AUTO with a test-only grant.

## Diagram

```mermaid
sequenceDiagram
  actor E as Entomologist (W41)
  participant API as API
  E->>API: GET /material-requests/?page&page_size&center&code&include_voided
  API-->>E: rows {code, recipient, lot, location, quantity, notifications[], delivery_id, is_voided}
  Note over E,API: Missing in web, 403 in API for every profile:<br/>POST /material-requests/ (create)<br/>POST /{id}/cenaprece-notification/ {reference, date, evidence_ids}<br/>POST /{id}/deliver/ {command_id, signature_upload_id, expected_revision}<br/>POST /{id}/void/ {reason}
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W41 `/lab/material-requests` (`web/src/lab/W41Page.tsx`, `LabListScreen`; route `web/src/lab/routes.tsx:108-113`) | list, filter center and code, "show voided" | `GET /material-requests/` (`web/src/lab/lab-lists.ts:126-137`) | columns code, recipient, place, quantity, notice (recorded / pending), delivery (blocked / not delivered / delivered / voided) (`use-lab-list-columns.tsx:155-197`) | quick view | COMPLETO-RECORRIDO (M1, M2); UI NO VERIFICADO (no W41 Vitest) |
| 2 | W41 quick view (`use-lab-details.tsx:158-190`) | open a row | data from the list row | facts + each notification's folio and date | — | NO VERIFICADO (no rows on the demo) |
| 3 | (none) | register a request | `POST /material-requests/` (`backend/lab/shipments/views.py:135-142`) | request with code, revision 0 | 4 | FALTANTE in web; API 403 for entomologist and admin (W1) |
| 4 | (none) | record the CENAPRECE notification (date, folio, verified upload) | `POST /material-requests/{id}/cenaprece-notification/` | one revision per evidence | 5 | FALTANTE in web; API 403 (W3) |
| 5 | (none) | record delivery with a signature upload | `POST /material-requests/{id}/deliver/` | refused until a notification exists; then one signed stock debit | — | FALTANTE in web; API 403 (W4); service COMPLETO-AUTO |
| 6 | (none) | void with reason | `POST /material-requests/{id}/void/` | voided; a delivered request keeps its signed movement | — | FALTANTE in web; API 403 (W5) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a8/lab09.py` (outside git). Web sessions.

- **M1:** `demo-entomologist` and `demo-admin` list → 200, count 0. Both hold only `material_request.read` (`/me/`).
- **M2:** `code=S-0001`, `include_voided=true`, `ordering=-created_at`, an unknown center UUID → 200 count 0; `ordering=bogus` → 400 `invalid_choice`; `center=bad` → 400 `invalid`.
- **W1:** create `{recipient_institution, lot_id: WBF-L-03093F, location_id: LOC-MER-01, quantity: 1}` → 403 `permission_denied` as entomologist and as admin.
- **W2–W5 (admin, unknown id):** retrieve → 404; notification, delivery and void → 403 (the permission check runs before the lookup).
- **P:** regulatory, warehouse, supervisor, coordinator and government → 403 on the list.
- **No grant attempted:** an admin cannot grant a code they do not hold (proven in [peo-05-roles-matrix.md](peo-05-roles-matrix.md), and the same path was refused in [lab-06-uieb-shipment.md](lab-06-uieb-shipment.md)).

## Lists, states and validations
- **List:** server paging (25), filters center (lookup) and exact code, "show voided" (`lab-lists.ts:64-67`); the active center is sent when set; no sortable columns in the web. Responses are `private, no-store` (shared shipment read viewset).
- **States (from the projection):** blocked (no notification) → not delivered (notification recorded) → delivered; voided at any point. The web derives them in `use-lab-list-columns.tsx:164-169`.
- **Write rules (API, read in code and proven by tests):** strict payloads; positive quantity; the unit version comes from real positive custody at the location; notification needs ≥ 1 verified, owned upload (max 20); delivery needs `command_id`, a verified signature upload and `expected_revision`; same command → same receipt, changed command → conflict (`backend/lab/shipments/serializers.py:37-57`, `README.md:21-30`).
- **Spec fields not modeled:** "what for" (purpose), the request document and the requesting contact shown in the W41 design are not in `MaterialRequest` (`backend/lab/shipments/models.py:57-66`) (G3).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Delivery before the notification | refused, no stock effect | `test_lab_shipments_b_22.py::test_delivery_requires_recorded_verified_notification_before_any_stock_effect` |
| Unverified or foreign signature upload | refused before receipt or debit | `::test_signature_must_be_verified_and_owned_before_receipt_or_debit` |
| Network loss and retry of a delivery | same receipt, one debit; a changed command conflicts | `::test_delivery_replay_returns_same_receipt_and_one_debit_but_changed_command_conflicts` |
| Two people deliver at once | retryable contention, then exactly one | `::test_competing_delivery_returns_retryable_contention_then_exact_once_replay` |
| Stale revision, void after delivery | 409; the signed movement is kept | `::test_stale_delivery_cas_and_void_after_delivery_preserve_the_signed_movement` |
| Foreign org, center or quadrant | 404 / hidden before count | `::test_request_http_default_deny_and_org_center_quadrant_concealment` |
| Session expired on W41 | shared `LabListScreen` session guard | NO VERIFICADO (no W41 test) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Backend | `test_lab_shipments_b_22.py` (12; 8 on material requests) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | 12/12 pass (part of a 124/124 run of 6 files) |
| Web | none for W41 (`grep material-requests` in `web/src/**/*.test.*` finds nothing) | — | — |

The backend tests grant all eight shipment and material codes to a test profile (`test_lab_shipments_b_22.py:39-53`), so they prove the service, not a reachable flow.

## Gaps found in this flow
- **LAB-09-G1:** no profile can create, notify, deliver or void a material request. `material_request.create|notify|deliver|void` are in no default profile, the admin included (`backend/organizations/defaults.py:125,241` give only `material_request.read`), and an admin cannot grant them (PEO-05-G2). Blocks integral test: yes (no request can exist). Production: yes. Destination: #431 (same checklist item as PEO-05-G2 and LAB-06-G1: decide the owning profiles and seed the codes).
- **LAB-09-G2:** W41 is list-only. There is no register form, no notification form (date, folio, document upload), no delivery with signature and no void; `lab-lists.ts:126-137` is the only material call (orphans in `docs/flows/inventory.md:587`). Blocks integral test: yes for W41. Production: yes if third parties request material. Destination: new issue (real new scope: W41 write screens), after Q1.
- **LAB-09-G3:** the design's "what for", request document and requesting contact are not stored (`backend/lab/shipments/models.py:57-66`). Blocks: no / no. Destination: the G2 issue.
- **LAB-09-G4:** regulatory gets 403 on W41 (P) although the spec names ENT and REG, and the design says the notification is recorded "by the lab or regulatory". Blocks: no. Destination: #431 (seed decision together with G1).
- **LAB-09-G5:** no Vitest test for W41 (list, states, quick view). Blocks: no / no. Destination: the G2 issue.

## Questions for the owner
1. Do third parties really request material in this program? If yes, which profiles register, notify, deliver and void?
2. Must the request store its purpose and the institution's request document?
3. Who records the CENAPRECE notification: lab, regulatory, or both?

## Data left on `wbflows`
- None. Every write attempt was refused (403).
