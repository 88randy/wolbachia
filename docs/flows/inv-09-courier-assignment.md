# INV-09: assignment to couriers (W15), delivery to the phone

- **Roles:** warehouse and admin (W15: suggest, plan, revise, release, cancel; `inventory.allocate`). Supervisor reads deliveries only. Courier receives on P8.
- **Goal:** the warehouse plans a day's supplies for a courier (from the schedule suggestion), releases them, and the phone shows the delivery; a wrong release can be cancelled with a reason before the courier signs.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path. Plan → release → receipt on the phone is in [FLD-02](fld-02-supply-receipt.md) (not repeated). This file adds suggestion, revise, cancel and the phone view of a cancel (A1–A9). P8 rendering is NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor W as Warehouse (W15)
  participant API as API
  participant M as Phone (bootstrap / changes)
  W->>API: GET /courier-assignments/suggestion/?date&courier
  W->>API: POST /courier-assignments/ {command_id, courier_id, origin_id, date, shift_id?, lines[]}
  W->>API: PATCH /courier-assignments/{id}/ {command_id, expected_revision, lines[] with NEW ids}
  W->>API: POST /inventory-intents/ {kind: assignment_release} -> POST /courier-assignments/{id}/release/ {intent_id}
  API-->>M: supplies[] row: released, signature pending_phone
  W->>API: POST /inventory-intents/ {kind: release_cancel, reason_code, reason} -> POST /courier-assignments/{id}/release-cancellations/ {intent_id}
  API-->>M: row lifecycle cancelled (P8 stops offering it)
  Note over M: receipt on P8: see FLD-02
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W15 `/inventory/assignments` | list a courier's deliveries | `GET /courier-assignments/?courier=` (`allocation-query.ts:71`) | page; `ordering=-date` → 400 (allowed: `created_at`, …) | plan | COMPLETO-RECORRIDO (A1, A9c); FLD-02 S1 |
| 2 | W15 new | schedule suggestion for tomorrow | `GET /courier-assignments/suggestion/?date&courier` | `assessed`, schedule rev 44, 1 line × 3 bags; supervisor → 403 | plan | COMPLETO-RECORRIDO (A2, A2b) |
| 3 | W15 new | plan | `POST /courier-assignments/` (`allocation-intent.ts:130`) | 201 rev 1; same `command_id` → same assignment; supervisor → 403 | revise / release | COMPLETO-RECORRIDO (A3, A3b, A3a) |
| 4 | W15 panel | revise quantities | `PATCH /courier-assignments/{id}/` (`use-assignment-draft.ts:76-90`, new line ids) | 201 rev 2; old revision → 409 `supply_revision_conflict`; reusing a line id → **500** | release | COMPLETO-RECORRIDO (A9, A9b); 500 in A4, A4b (INV-09-G1) |
| 5 | W15 panel | release (warehouse does not sign) | `POST /inventory-intents/` → `POST /courier-assignments/{id}/release/` (`allocation-intent.ts:90,116`) | 201; lifecycle `released`, signature `pending_phone` | phone | COMPLETO-RECORRIDO (A5); FLD-02 S2 |
| 6 | (phone background) | bootstrap | `GET /field/bootstrap/` | row date 2026-12-08, `released`, line 3.000000 | P8 | COMPLETO-RECORRIDO (A6) |
| 7 | W15 panel | cancel the release with a reason | `POST /inventory-intents/ {kind: release_cancel}` → `POST /courier-assignments/{id}/release-cancellations/` (`allocation-intent.ts:57`) | reason of 5 characters → 400 `void_reason_too_short`; valid → 201; same intent → same cancellation; lifecycle `cancelled` with code, text and author | phone | COMPLETO-RECORRIDO (A7a, A7, A7c, A8) |
| 8 | (phone background) | bootstrap after the cancel | `GET /field/bootstrap/` | row `cancelled`, no signature; P8 hides it | — | COMPLETO-RECORRIDO (A8b); P8 hiding is COMPLETO-AUTO (`pending-deliveries.test.ts`, FLD-02) |
| 9 | P8 | courier counts and signs | sync `supplies.receive` | see FLD-02 | W16 | COMPLETO-RECORRIDO in FLD-02 |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a3/r9.py`, `r10.py`. Warehouse `demo-warehouse`, courier `demo-courier-2`, lot `L-MER-BAG` from LOC-MER-01, date 2026-12-08.
- **A2:** suggestion `assessed` with one line (3 sample bags) from the published schedule.
- **A3:** assignment `bdf358ac…` rev 1; repeat → same id. Supervisor POST → 403.
- **A4 / A4b:** PATCH that reuses the line id → 500 (`IntegrityError: duplicate key … inventory_supplyassignmentline_pkey`, API log).
- **A5–A6:** release 201; courier bootstrap shows the row `released`, `pending_phone`.
- **A7–A8b:** cancel intent with "corto" → 400; with a valid reason → 201, cancellation 201, repeat → same id; W15 lifecycle `cancelled`, `data-entry-error`, "Plan liberado por error (WBF replay)"; phone row `cancelled`.
- **A9:** after the cancel the plan is editable again: PATCH with new line ids → rev 2 (planned); old revision → 409.

## Lists, states and validations
- W15 list: page-based server paging, filters in the URL, courier kept in history state, never in the URL (FLD-02).
- Suggestion: a missing schedule says so; quantities are never invented.
- Release and cancel use a prepared intent (`expected_revision`, evidence roles) and then execute it by `intent_id`; both are idempotent by intent. Cancel reason: catalog `void-reason` (`data-entry-error`, `duplicate-record`, `wrong-location`, `other`), text 10–1000.
- Biological lots need the day's condition readings at the origin before release (`condition_slot_missing`, FLD-02-G3).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Stale revision | 409 `supply_revision_conflict` with `current_revision` | A9b; `assignment.test.tsx` |
| Stock gone between plan and release | 409 shows the failing line | `assignment-stock-failure.test.tsx` |
| Inventory lock busy | 429 `inventory_in_progress`; the web retries the whole request | FLD-02 S2 |
| Release cancelled before the receipt | phone stops offering it; a late receipt goes to review | FLD-02 table; `test_delivery_signature_receipt.py` |
| Lost response | same `command_id` / `intent_id` returns the stored result | A3b, A7c |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/inventory/allocation/*.test.ts(x)` (45: `assignment`, `assignment-stock-failure`, `allocation-pure`, `follow-ups`, `reconciliation`, `return-accept`, `write-off*`) | `cd web && npx vitest run src/inventory/allocation` | 45/45 pass |
| Backend | `test_inventory_allocations_b_10.py`, `test_inventory_allocation_followups.py`, `test_inventory_pending_returns_445.py` | pytest in `wbflows-api-1`, DB `wbf_a` | 279/279 pass (shared run of 13 files, listed in INV-06) |
| Mobile | P8 tests | see [FLD-02](fld-02-supply-receipt.md) | 37/37 there |

## Gaps found in this flow
- **INV-09-G1:** a revise that reuses an existing line id returns 500 instead of a 400/409 (`backend/inventory/allocations/planning.py:70` `bulk_create`; `validate_lines` only checks duplicates inside the body). The web always sends new ids (`web/src/inventory/allocation/use-assignment-draft.ts:85`), so the UI never hits it. Blocks: no / no. Destination: backlog.
- **INV-09-G2:** the supervisor cannot plan, suggest or release (A2b, A3a), although `docs/web-screens.md` lists W15 for SUP. Same as FLD-02-G1. Destination: #431 + owner question (already asked in FLD-02).
- **Phone (NO VERIFICADO, #431):** P8 list after a cancel on the S24.

## Data left on `wbflows`
- Assignment `bdf358ac…` for `demo-courier-2`, date 2026-12-08, rev 2, planned (its first release `2476ba15…` cancelled).

## Questions for the owner
- See FLD-02 (who plans and releases).
