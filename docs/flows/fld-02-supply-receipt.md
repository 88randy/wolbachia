# Flow FLD-02: warehouse releases a W15 delivery, the courier signs and receives it on P8

- **Roles:** warehouse or admin (web W15: plan and release; needs `inventory.allocate`), courier (mobile P8: count and sign), supervisor (web W16 reconciliation; read of W15 rows).
- **Goal:** a planned delivery is released from the warehouse, reaches the phone in the bundle, and the courier records the received quantities with a drawn signature. The receipt reaches the server as an idempotent `supplies.receive` event and the office sees the delivery as received and signed.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path. Mobile P8 is COMPLETO-AUTO (node tests) and NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor W as Warehouse (W15)
  participant API as API
  participant M as Phone (P8, SQLite outbox + file journal)
  actor C as Courier
  actor S as Supervisor (W16)
  W->>API: POST /courier-assignments/ (plan) or reuse the planned row
  W->>API: POST /inventory-intents/ {kind: assignment_release, expected_revision, evidence[]}
  W->>API: POST /courier-assignments/{id}/release/ {intent_id}
  API-->>M: bootstrap / changes: supplies[] row with releases[] (lines, plan_revision, warehouse_signed)
  C->>M: P8: count each line, explain differences, draw signature
  M->>API: POST /field/uploads/ -> PUT content -> finalize (signature PNG)
  M->>API: sync supplies.receive {command_id, assignment_id, release_id, plan_revision, expected_revision, signature_upload_id, actual_lines[]}
  API-->>M: accepted -> SupplyEvent + SupplyReceipt; lifecycle "received", signature "signed"
  S->>API: GET /reconciliations/?courier=… (W16), GET /courier-assignments/{id}/ (W15)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W15 `/inventory/assignments` | warehouse lists the courier's deliveries | `GET /courier-assignments/?courier=…` (`allocation-query.ts:71`) | 4 rows; today's is planned (status `cancelled` from a seed correction, so editable again) | release | COMPLETO-RECORRIDO (S1) |
| 2 | W15 assignment panel | plan a new delivery (FLD-10 run) | `POST /courier-assignments/` (`allocation-intent.ts:130`) | assignment rev 1 | release | COMPLETO-RECORRIDO (FLD-10 E1: 201) |
| 3 | W15 assignment panel | release without warehouse signature ("waits for the phone") | `POST /inventory-intents/` then `POST /courier-assignments/{id}/release/` (`use-assignment-panel.ts:63-85`, `allocation-intent.ts:90,116`) | `OriginReleaseProof`; lifecycle `released`, signature `pending_phone` | phone | COMPLETO-RECORRIDO (S2: 201, 201; repeat with the same intent returns the same release) |
| 4 | (background) | phone downloads the release | `GET /field/bootstrap/` or sync `changes.supplies` | row with `releases[0].lines[]`, `plan_revision`, `warehouse_signed: false` | P8 | COMPLETO-RECORRIDO (S3) |
| 5 | P8 (`features/supply-receipt/P8Screen.tsx`) | count lines (Decimal6, declared unit), mismatch reason or Other, draw signature | none (local) | signed draft + outbox + signature enrollment in one transaction | sync | COMPLETO-AUTO (`m-05*.test.ts`, `delivery-signature.test.ts`); screen NOT VERIFIED on device (#431) |
| 6 | (background) | upload the signature, then the event | `POST /field/uploads/`, `PUT …/content/`, `POST …/finalize/`, sync `supplies.receive` | `SupplyEvent` + `SupplyReceipt`; lifecycle `received`, signature `signed`, channel `courier_device` | W15/W16 | COMPLETO-RECORRIDO (S5, S6) |
| 7 | W15 detail, W16 `/inventory/reconciliations` | office reads the outcome | `GET /courier-assignments/{id}/`, `GET /reconciliations/?courier=…` | received + signed; reconciliation rows for the supervisor | FLD-16 | COMPLETO-RECORRIDO (S7) + Vitest (below) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a/fld02.py`. Courier `demo-courier-3` with open shift JOR-0273 (FLD-01). Warehouse `demo-warehouse` (web session).

- **S1:** `GET /courier-assignments/?courier=…` → 200, count 4. Today's delivery `6324a13e…` had lifecycle `cancelled` ("Plan liberado por error…", seed data).
- **S2:** `POST /inventory-intents/` → first answer 429 `inventory_in_progress` (another agent held the inventory lock; the web retries the whole request), then 201. `POST /courier-assignments/{id}/release/` → 201 release `ddc1df0d…`; repeat with the same `intent_id` → 201, same release.
- **S2b:** `demo-supervisor` can read `GET /courier-assignments/` (200, count 24) but `POST /inventory-intents/` → 404 (no `inventory.allocate`; scoped queryset hides it).
- **S3:** phone bootstrap row: lifecycle `released`, signature `pending_phone`, 2 lines × 40 (paddles, bags).
- **S4:** `supplies.receive` with `signature_upload_id: null` (with and without `shift_id`) → `rejected supply_signature_required` (rule `delivery_signature_mode = 0`, warehouse did not sign).
- **S5:** signature upload: authorize 201, PUT 204, finalize 200 `verified`.
- **S6:** `supplies.receive` signed, exact quantities → `accepted`; resend same UUID → same `accepted`. A second receipt with a new `command_id` and the old `expected_revision 0` → `in_review supply_state_conflict` (G2).
- **S7:** W15 detail → lifecycle `received`, signature `{state: signed, channel: courier_device, captured_by: <courier name>}`. Supervisor `GET /reconciliations/?courier=…` → 200, count 4.
- **FLD-10 E1–E3:** the same chain with a biological lot (`L-MER-WOLB-04`): `POST /courier-assignments/` 201; release first answered 409 `inventory_state_conflict` `condition_slot_missing` (unblocked by role warehouse); after 3 × `POST /lots/{id}/conditions/` (201) the release → 201; signed receipt → `accepted`.

## Lists, states and validations
- **W15 list:** page-based server paging, filters in the URL (`DELIVERY_TABLE`, `allocation-table.ts:35`); tab counts are one-row reads per status. The chosen courier travels in history state, never as an id in the URL (Vitest "the chosen courier rides in the history state…").
- **W15 suggestion:** `GET /courier-assignments/suggestion/?date&courier`; a missing schedule shows "no suggestion", never invented quantities.
- **Release:** optimistic revision (`expected_revision`); a 409 shows the stock line that failed (`assignment-stock-failure.test.tsx`). Biological lots need the day's condition readings (`condition_slot_missing`).
- **P8 validations:** signature required according to `delivery_signature_mode` (0 either, 1 warehouse, 2 phone); every mismatch needs a reason or Other text; quantities keep the declared unit (no box → piece conversion); repeated lot scans only change feedback.
- **Server validations:** release must belong to the assignment and `plan_revision` (`supply_inaccessible`); plan changed → `in_review supply_assignment_changed`; stale `expected_revision` → `in_review supply_state_conflict`; signature problem → rejected (`backend/inventory/allocations/handlers.py:45-86, 108-136`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network / restart / lost HTTP ack | signed receipt survives; retries the original UUID once | `m-05.test.ts` "M05 signed local receipt survives restart and assignment change, then lost HTTP acknowledgement retries the original UUID once" |
| Signature not yet verified | the JSON event waits; unrelated events still sync | `m-05.test.ts` "M05 unverified signature blocks its JSON before LIMIT…"; `receipt-upload-eligibility.test.ts` |
| Plan revised after capture | the captured original stays; server sends it to review | `m-05.test.ts` "…keeps its original plan and units when a newer plan arrives…"; `test_inventory_allocations_b_10.py` |
| Release cancelled by the warehouse | phone stops offering it; a receipt for it waits for review | `test_courier_plan_refresh.py::test_cancelling_a_release_changes_the_bundle…`; `test_delivery_signature_receipt.py::test_a_receipt_for_a_release_the_warehouse_cancelled_waits_for_review` |
| Inventory lock busy | 429 `inventory_in_progress`; the web retries the whole request | S2 |
| Same UUID resent | stored result | S6 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-05.test.ts`, `m-05-scanner.test.ts`, `m-05-editor.test.ts`, `m-05-ui.test.ts`, `delivery-signature.test.ts`, `pending-deliveries.test.ts`, `receipt-upload-eligibility.test.ts`, `supply-projections.test.ts`, `signature-need.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 37/37 pass |
| Web | `src/inventory/allocation/assignment.test.tsx` (8), `assignment-stock-failure.test.tsx` (2), `allocation-pure.test.ts` (5), `follow-ups.test.tsx` (8) | `cd web && npx vitest run <paths>` | 23/23 pass |
| Backend | `test_inventory_allocations_b_10.py` (28), `test_delivery_signature_receipt.py` (8), `test_courier_plan_refresh.py` (4) | pytest in `wbflows-api-1`, DB `wbf_a` | 40/40 pass |
| E2E | `web/e2e/w-15.spec.ts`, `w-16.spec.ts` exist (mocked API); not run here | — | — |

## Gaps found in this flow
- **FLD-02-G1:** the flow index names the supervisor, but W15 needs `inventory.allocate` (`web/src/inventory/routes.tsx:94-101`), which only warehouse and admin hold. The supervisor reads deliveries and reconciles (W16) but cannot plan or release (S2b: 404). Blocks integral test: no (use `demo-warehouse`). Destination: #431 (script uses the warehouse role) + owner question.
- **FLD-02-G2:** a second `supplies.receive` with a new `command_id` for an already received delivery is not rejected: it lands `in_review supply_state_conflict` (S6) and adds an item to W30. The phone never sends it (it hides received deliveries, `pending-deliveries.test.ts`), so the risk is low. Blocks: no. Destination: backlog.
- **FLD-02-G3:** releasing a biological lot needs that day's condition readings (`condition_slot_missing`, FLD-10 E2). This is a rule, not a bug, but the #431 script must record W18 conditions before W15 release. Destination: #431.
- **Phone (NO VERIFICADO, #431):** P8 rendering, QR lot scan with the camera, the signature pad (native raster), and upload of the signature over mobile data.

## Questions for the owner
- Should the center supervisor be able to plan and release deliveries (W15), or does that stay with the warehouse?
- A repeated receipt for an already received delivery: reject it outright instead of sending it to review?
