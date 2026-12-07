# INV-06: transfer and dispatch (W12)

- **Roles:** warehouse (W12: prepare and dispatch; `transfer.create`, `transfer.dispatch`). Admin also. Supervisor reads only.
- **Goal:** the warehouse prepares a transfer from a warehouse to a center (lines by scan or selection), signs, and dispatches it. Dispatch debits the origin; the transfer is "in transit" until W13 (INV-07). Third step of journey R1.
- **Priority:** P1.
- **Status:** PARCIAL. Prepare and dispatch over REST are COMPLETO-RECORRIDO (T1–T4) and COMPLETO-AUTO; scanning a printed lot label in W12 is ROTO (INV-05-G2). The sync contract (`transfer.dispatch` / `transfer.receive`) also works but has no mobile producer (INV-06-G1).

## Diagram

```mermaid
sequenceDiagram
  actor W as Warehouse (W12)
  participant API as API
  participant Ph as Phone sync (no producer today)
  W->>API: GET /transfers/preparation-locations/?action=create
  W->>API: GET /transfers/preparation-stock/?action=create&origin&destination&search=<scan>
  W->>API: POST /transfers/ {code, origin_id, destination_id, lines[]}
  API-->>W: 201 prepared (rev 1); same body again -> 200 same event
  W->>API: POST /field/uploads/ -> PUT content -> finalize (drawn signature PNG)
  W->>API: POST /transfers/{id}/dispatch/ {command_id, signature_upload_id, expected_revision}
  API-->>W: 201 dispatch (rev 2), origin debited, state dispatched
  Ph-->>API: alt: sync transfer.dispatch {transfer_id, command_id, signature_upload_id, expected_revision}
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W12 `/inventory/transfers/new` | origin and destination | `GET /transfers/preparation-locations/?action=create` (`new/preparation-query.ts:21`) | 7 places | stock | COMPLETO-RECORRIDO (T1) |
| 2 | W12 scan bar | scan or type a lot code | `GET /transfers/preparation-stock/?action=create&origin&destination&search=` (`new/use-transfer-scan.ts:62-71`) | code → 1 row, available 30, no blockers; printed QR text → 0 rows | lines | COMPLETO-RECORRIDO for the code (T2); ROTO for the QR (T2b, INV-05-G2) |
| 3 | W12 | prepare | `POST /transfers/` (`new/use-prepare-transfer.ts:47`) | 201 `prepared` rev 1, no stock movement; same body → 200 same event; duplicate line → 400 `transfer_identity_conflict` | sign | COMPLETO-RECORRIDO (T3, T3b, T3c) |
| 4 | W12 | supervisor tries to prepare | `POST /transfers/` | 403 | — | COMPLETO-RECORRIDO (T3d) |
| 5 | W12 record | draw sender signature, upload | `POST /field/uploads/`, `PUT …/content/`, `POST …/finalize/` (`transfer-evidence.ts:56-130`) | `verified` (no parent context) | dispatch | COMPLETO-RECORRIDO (T4b) |
| 6 | W12 record | dispatch | `POST /transfers/{id}/dispatch/` (`use-transfer-write.ts:21`) | 201 `dispatch` rev 2 + `operation_id`; origin 30 → 20; list state `dispatched` | W13 | COMPLETO-RECORRIDO (T4, T4e, T4f) |
| 7 | W12 record | retry after a lost response; stale revision; unknown signature | same | same command → 200 same event; new command with rev 1 → 409 `transfer_revision_conflict`; unknown upload → 409 `transfer_evidence_required` | — | COMPLETO-RECORRIDO (T4c, T4d, T4a) |
| 8 | (phone sync, no UI) | dispatch from a device | `POST /field/sync/` `transfer.dispatch` | admin device → `accepted`, resend → same; courier → `rejected transfer_inaccessible` | W13 | COMPLETO-RECORRIDO (E4, E4b, E6); no mobile producer (INV-06-G1) |

## Two contracts for the same action

| | REST (web W12/W13) | Sync (`field_sync`) |
|---|---|---|
| Dispatch | `POST /transfers/{id}/dispatch/` `{command_id, signature_upload_id, expected_revision}` | event `transfer.dispatch` schema 1, payload = same + `transfer_id` (`backend/inventory/transfers/serializers.py:58-61,137-138`) |
| Receipt | `POST /transfers/{id}/receive/` `{…, scanned[], missing[], evidence_ids[]}` | event `transfer.receive`, same + `transfer_id`, optional `dispatch_source_event_id` (`serializers.py:124-142`) |
| Errors | 400 / 403 / 404 / 409 `inventory_state_conflict` + `blocked_by` / 429 `Retry-After` | `rejected transfer_inaccessible`; `in_review` `transfer_state_conflict`, `transfer_evidence_required`, `transfer_safety_blocked` (`handlers.py:25-82`) |
| Shift | n/a | `checks_shift=False` (`handlers.py:89-106`) |
| Writer | one: `apply_transfer_locked` (`transitions.py`) | same writer |
| Caller | web | none in `mobile/src` (inventory.md) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a3/r1c.py`, `r1f.py`. Warehouse `demo-warehouse` (web session), lot `WBF-L-03093F` (INV-02), origin LOC-MER-01, destination LOC-MER-07 (first run) and LOC-MER-02 (second run).
- **T1–T3:** `WBF-T-BB4C97` (10 units) prepared → 201; same body → 200 same `transfer_id`; duplicate line → 400; `demo-supervisor` → 403.
- **T4:** random `signature_upload_id` → 409 `transfer_evidence_required`; real upload (authorize 201, PUT 204, finalize `verified`) → dispatch 201 rev 2; same command → 200 same event; new command with rev 1 → 409 (current 2). Origin stock 20. List state `dispatched`.
- **E4 (sync):** `WBF-T-S-A382` (2 units) prepared on the web; `demo-admin` phone login → bootstrap 200 → phone upload verified → `transfer.dispatch` → `accepted`; resend → same; the web detail shows `prepared`, `dispatch` events.
- **E6 (sync):** `demo-courier-2` `transfer.dispatch` for `WBF-T-C-FC2A` → `rejected transfer_inaccessible` (no `transfer.dispatch`).

## Lists, states and validations
- **W12 list:** server paging, ordering `code|created_at`, search `code`, facets `origin`, `destination`, `lot`, `state`, `created_at_from/_before` (`backend/inventory/transfers/views.py:92-102`). States seen: `prepared`, `dispatched`, `discrepancy`, `resolved`, `received`.
- **Preparation:** only stock at the origin is listed; blocked choices are shown in red with their reason and block the submit (`transfers/README.md`). A biological lot needs the day's two readings at the origin (`condition_slot_missing`).
- **Dispatch:** signature required and verified; `expected_revision`; quantities are exact decimals (≤ 6 places).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Lost response | same `command_id` returns the stored event | T4c; `transfer-session.test.tsx` "lost receipt retry UUID/body" |
| Session expired | no POST replay after reauthentication | `transfer-session.test.tsx` |
| Stale revision | 409, draft kept, blockers shown | T4d; `transfer-session.test.tsx` |
| Inventory lock busy | 429 with `Retry-After: 1`, manual retry | `transfers/README.md`; `test_transfer_locks_106.py` (not run) |
| Permission revoked | draft retired | `transfer-session.test.tsx` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/inventory/transfers/**` (60 + 29 in `new/`) | `cd web && npx vitest run src/inventory/transfers …` | 89/89 pass (part of 237/237) |
| Backend | `test_inventory_b_08.py`, `test_inventory_condition_status.py`, `test_inventory_transfers_106.py`, `test_transfer_policy_106.py`, `test_transfer_manifest_337.py`, `test_transfer_preparation_337.py`, `test_piece_discrepancy_codes_406.py`, `test_reporting_labels.py`, `test_label_pdf.py`, `test_bag_labels.py`, `test_inventory_allocations_b_10.py`, `test_inventory_allocation_followups.py`, `test_inventory_pending_returns_445.py` | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | 279/279 pass (7 min 10 s) |
| E2E | `web/e2e/w-10.spec.ts` (mocked API); not run here | — | — |

## Gaps found in this flow
- **INV-06-G1:** two contracts for one action. The sync handlers work (E4, E5) but no phone screen sends them, and a sync receipt that hits a hold goes to W30 (INV-07 E5). Blocks: no / no. Destination: backlog; owner question (keep for a future warehouse phone, or remove).
- **INV-06-G2:** a printed lot label is not recognized by the W12 scan. See INV-05-G2 (#454).
- **INV-06-G3:** a prepared transfer cannot be cancelled over HTTP (`transfers/README.md`: no HTTP void). `WBF-T-C-FC2A` stays `prepared`. Blocks: no / no. Destination: backlog.
- **Doc drift:** `web/src/inventory/transfers/README.md` says signatures are uploaded images "rather than a drawing canvas"; the screen uses `SignaturePad` (`TransferSignature.tsx:3,31`), as the owner decided (drawn signatures).

## Data left on `wbflows`
- Transfers `WBF-T-BB4C97` (discrepancy, see INV-07/08), `WBF-T-B-4ABD` (dispatched, receipt blocked by a hold), `WBF-T-B-CE96` (resolved), `WBF-T-S-A382` (received by sync), `WBF-T-C-FC2A` (prepared).
- Verified signature uploads of `demo-warehouse` and `demo-admin`; one admin phone device session; one rejected `transfer.dispatch` FieldEvent of `demo-courier-2`.

## Questions for the owner
1. Will a warehouse or center phone ever dispatch or receive transfers? If not, should the `transfer.dispatch` / `transfer.receive` sync handlers be removed?
2. Should a prepared transfer that will not leave be cancellable from W12?
