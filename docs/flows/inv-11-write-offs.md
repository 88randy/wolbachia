# INV-11: shrinkage and write-offs (W17)

- **Roles:** warehouse (W17 `/inventory/write-offs`, `inventory.write_off`); entomologist and admin dispose whole lab bags in W39 (`bag.dispose`, same form, LAB-07). Supervisor has no write-off permission by default (prepare → 404).
- **Goal:** material that is expired, damaged or lost leaves stock with a reason, a responsible person, a date and, for biological material, a verified RPBI handling receipt. A wrong write-off is voided with a reason and the stock comes back. Nothing is deleted.
- **Priority:** P2.
- **Status:** ROTO. A plain (non-biological) lot write-off and its void work exactly as the web sends them (Z1–Z4), and the void and list path is COMPLETO-RECORRIDO (Y1–Y6). A biological lot write-off from W17 (and every bag disposal from W39) always fails with 409 `supply_evidence_required`: the web never binds the RPBI upload to the prepared intent (INV-11-G1). Vitest passes because it mocks the execute call.

## Diagram

```mermaid
sequenceDiagram
  actor W as Warehouse (W17)
  participant API as /api/v1
  W->>API: POST /field/uploads/ -> PUT content -> finalize {} (RPBI photo, unbound)
  W->>API: POST /inventory-intents/ {kind lot_write_off, lot_id, location_id, unit_version_id, quantity, expected_revision, reason_code, reason, owner_id, date, evidence[{rpbi, upload_id}], command_id}
  API-->>W: 201 intent
  Note over W,API: missing in web: POST /field/uploads/{id}/finalize/ {context: inventory_intent} (G1)
  W->>API: POST /write-offs/ {intent_id}
  API-->>W: 201 write_off (stock - quantity) | 409 supply_evidence_required
  W->>API: GET /write-offs/?kind&date_from&date_to&reason_code&include_voided
  W->>API: POST /write-offs/{id}/void/?kind=lot {command_id, reason_code, reason}
  API-->>W: 201 voided, stock restored
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W17 form | pick lot or scan code, quantity, reason, date | `GET /lots/`, reason catalog `GET /catalogs/void-reason/items/` (write-off codes `expired`, `damaged`, `lost`, `other`: `web/src/void/use-void-reasons.ts:8-20`) | blockers listed until complete (`write-off-draft.ts:44-78`) | 2 | COMPLETO-AUTO (`write-off.test.tsx`) |
| 2 | W17 form | attach RPBI receipt (biological) | `POST /field/uploads/` … `finalize` without context (`RpbiEvidence.tsx`, `transfer-evidence.ts`) | verified unbound upload | 3 | COMPLETO-RECORRIDO (W3) |
| 3 | W17 submit | prepare + execute | `POST /inventory-intents/`, `POST /write-offs/ {intent_id}` (`write-off-draft.ts:95-121`, `allocation-intent.ts:144-156`) | plain lot: 201, stock −1. Biological lot: 409 `supply_evidence_required` | 4 | plain COMPLETO-RECORRIDO (Z1–Z3); biological ROTO (W5; G1) |
| 3b | (API only) | bind the RPBI to the intent, then execute | `POST /field/uploads/{id}/finalize/ {context: {kind: inventory_intent, id}}`, `POST /write-offs/` | 201, stock 20 → 15 | 4 | COMPLETO-RECORRIDO (X1–X4); not done by the web |
| 4 | W17 list | filter, include voided | `GET /write-offs/?kind&date_from&date_to&reason_code&include_voided` | server filters; voided hidden by default | 5 | COMPLETO-RECORRIDO (Y2, Y6) |
| 5 | W17 row "Void" | void with reason | `POST /write-offs/{id}/void/?kind=lot` (`README.md` of allocation) | 201 voided, stock back 15 → 20 | — | COMPLETO-RECORRIDO (Y3–Y5, Z4) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a5/inv11.py`, `inv11b.py`, `inv11c.py`. User `demo-warehouse` (web session). Biological lot `WBF-L-A5737D` (INV-03, 20 eggs at LOC-MER-01, blocked by a breach); plain lot `L-MER-BAG` (seed, 330 bags).

- **W1:** prepare without evidence → 201; execute → 409 `supply_evidence_required`.
- **W2:** `demo-supervisor` prepare → 404.
- **W3–W4:** RPBI PNG upload (201 → 204 → `verified`). Prepare 500 with RPBI → 201; execute → 409 `supply_insufficient_stock`. Empty `reason_code` → 400 `blank`. Prepare with `expected_revision: 0` → 201; execute → 409 `supply_revision_conflict` (`current_revision: 1`).
- **W5 (what W17 sends):** fresh verified RPBI declared in the intent, no binding → execute 409 `supply_evidence_required`; replay → same answer.
- **X1–X4:** same, plus re-finalize of the verified upload with `context: {kind: inventory_intent, id}` → 200 `verified`; execute → **201** write-off of 5 with `rpbi_upload_id`. Stock 20 → 15 (Y1). A write-off of a lot blocked by a breach is allowed.
- **Y2:** `kind=lot` → 1; `reason_code=damaged` → 1; retrieve without `kind` → 400; with `kind=lot` → 200. `demo-entomologist` (`bag.dispose` only) sees 0 lot write-offs.
- **Y3:** void reason "x" → 400 `void_reason_too_short` (`min_length 10`); unknown code → 400 `void_reason_code_unknown`.
- **Y4–Y5:** void (`data-entry-error`) → 201; same command → identical 201; new command → 409 `already_voided`. Stock 15 → 20.
- **Y6:** default list → 0; `include_voided=true` → 1 with `is_voided`, `void_reason_code`, `voided_by_name`.
- **Z1–Z4 (plain lot, exactly the W17 body):** `L-MER-BAG` quantity 1, reason `lost`, `evidence: []` → prepare 201, execute 201, stock 330 → 329; void → 201, stock 330.

## Lists, states and validations
- Server paging and filters: `kind` (`lot|bag`, else 400), date range, `reason_code`, `include_voided` (`backend/inventory/allocations/serializers.py:340-343`). Voided rows struck through with reason, author and time (web README).
- A write-off never exceeds stock (`supply_insufficient_stock`) and pins the lot revision. Biological lots and every bag need exactly one RPBI receipt, bound to the intent (`backend/inventory/allocations/evidence.py:16-50`).
- Reasons: write-off codes come from the void-reason catalog; "Other" needs text (the web blocks short text; the server needs at least 10 characters for void reasons).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Lost reply on execute or void | same intent / command returns the stored answer | W5 replay, Y4 |
| Lot changed meanwhile | 409 `supply_revision_conflict`; the form keeps the input | W4 |
| Inventory lock busy | 429 `inventory_in_progress`, retried by the user | (helper retries) |
| Upload failed or pending | submit stays disabled with "missing verified RPBI" | `write-off.test.tsx` "W39 bag disposal is blocked without a verified RPBI…" |
| Session expired | first command frozen; only an explicit retry resends it; reauth never replays | allocation `README.md` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/inventory/allocation/write-off.test.tsx` (5), `write-off-consequences.test.tsx` | `cd web && npx vitest run src/inventory/allocation/write-off.test.tsx src/inventory/allocation/write-off-consequences.test.tsx` | 11/11 pass. They mock `POST /write-offs/` as 201, so they cannot see G1. |
| Backend | `test_inventory_allocations_b_10.py` (incl. `test_real_biological_lot_write_off_requires_bound_rpbi_and_never_exceeds_stock`), `test_inventory_allocation_followups.py` | pytest in `wbflows-api-1`, DB `wbf_a` | all pass (264 passed in the 15-file run) |

## Gaps found in this flow
- **INV-11-G1:** W17 and W39 never bind the RPBI receipt to the prepared intent, so every biological lot write-off and every bag disposal from the web fails with 409 `supply_evidence_required`. The server requires an `AttachmentLink` from the upload to that intent (`backend/inventory/allocations/evidence.py:35-43`). The web uploads the receipt unbound (`RpbiEvidence.tsx` → `TransferEvidence` without context) and only binds evidence when the draft carries an `attachment` (`web/src/inventory/allocation/allocation-intent.ts:146-155`); `buildWriteOffDraft` never sets one (`web/src/inventory/allocation/write-off-draft.ts:95-121`). Fix seen in the replay: after prepare, call `POST /field/uploads/{id}/finalize/` with `context: {kind: "inventory_intent", id}`. Blocks integral test: yes (biological write-off, W39 disposal). Blocks production: yes. Destination: #431 checklist (web fix plus a Vitest that asserts the bind call).
- **INV-11-G2:** the supervisor has no write-off permission and gets 404 (not 403) on prepare (W2). Blocks: no / no. Destination: owner question.

## Data left on `wbflows`
- Write-off `199444a4…` (5 of `WBF-L-A5737D`, reason `damaged`, RPBI bound) voided with `data-entry-error`; stock back to 20.
- Write-off `d4c040fb…` (1 of `L-MER-BAG`, reason `lost`) voided; stock back to 330.
- Four unexecuted write-off intents and three verified RPBI PNG uploads (one bound) by `demo-warehouse`.

## Questions for the owner
1. Can the supervisor record shrinkage at the center, or only the warehouse?
2. Is the RPBI receipt mandatory for every biological write-off, including expired eggs destroyed in the lab?
