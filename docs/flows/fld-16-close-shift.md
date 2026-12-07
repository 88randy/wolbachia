# FLD-16: close shift and reconcile supplies (P26, P27), seen in W16

- **Roles:** courier (mobile P26 close, P27 supplies), supervisor (web W16 daily reconciliation; W29 sees the closed shift, see FLD-17).
- **Goal:** at the end of the day the courier declares returns and shrinkage against the signed receipt, then closes the shift with the odometer. The server records custody deltas; the supervisor accepts the physical return in W16 with a handover signature.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path (C1–C8). W16 "Justify" and shrinkage with photo were not replayed (Vitest and backend tests only). P26/P27 screens are COMPLETO-AUTO and NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P26 / P27)
  participant M as Phone (SQLite outbox)
  participant API as POST /api/v1/field/sync/
  actor S as Supervisor (W16)
  C->>M: P26 pending points disposition, odometer, note
  C->>M: P27 returned / shrinkage per receipt line (+ photo for shrinkage)
  M->>M: supplies.reconcile events + shift.close in ONE outbox commit (reconcile first)
  M->>API: batch [supplies.reconcile, shift.close]
  API-->>M: accepted, accepted (Shift CLOSED, reconciliation frame rev+1, pending return)
  S->>API: GET /reconciliations/?... (W16) -> pending_returns
  S->>API: POST /inventory-intents/ {kind: return_accept, declaration, quantity, signature}
  S->>API: upload signature (context inventory_intent), POST /reconciliations/{id}/returns/accept/ {intent_id}
  API-->>S: acceptance (stock back at the origin location)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P26 | pending points need an explicit disposition; odometer; optional note | none (local) | low odometer warns but does not block; local close stops capture and location at once | P27 | COMPLETO-AUTO (`m-14.test.ts` "AC pending points and storage…", "AC2 location: local close stops a late native watcher…") |
| 2 | P27 | returned and shrinkage per signed receipt line | none (local) | only non-zero deltas become `supplies.reconcile` (`shift-close/reconciliation.ts:53-80`); `expected_revision` = reconciliation revision (`supplies.ts:27`); `used: []` always | close | COMPLETO-AUTO (`m-14.test.ts` "AC1 reconciliation: actual receipt return precedes close in one atomic outbox commit") |
| 3 | (background) | batch `[supplies.reconcile, shift.close]` | `POST /field/sync/` | reconcile applies (`inventory/allocations/handlers.py:45-85`), revision 2 → 3, pending return to the origin; shift `closed`, `odometer_close_km` stored | W16, W29 | COMPLETO-RECORRIDO (C1: both `accepted`) |
| 4 | (background) | resend `shift.close` (lost response) | same | same stored result | — | COMPLETO-RECORRIDO (C2) |
| 5 | (phone) | capture after the close | sync | `in_review captured_after_shift_close`; it blocks shift approval until resolved (FLD-17 V2–V5) | W30 | COMPLETO-RECORRIDO (C3) |
| 6 | P3 | bootstrap after close | `GET /field/bootstrap/` | `open_shift: null` | next day | COMPLETO-RECORRIDO (C4; first tries 429, see FLD-23) |
| 7 | W16 `/inventory/reconciliations` | supervisor lists | `GET /reconciliations/?…` (`allocation-query.ts:33-38`) | the row has `pending_returns` with `declaration_id` and `remaining` | accept | COMPLETO-RECORRIDO (C5) |
| 8 | W16 return sheet | accept return with handover signature | `POST /inventory-intents/` → upload (context `inventory_intent`) → `POST /reconciliations/{id}/returns/accept/ {intent_id}` (`allocation-intent.ts:77-86,114-151`) | acceptance qty 2, revision 4; replaying the same intent returns the same acceptance | — | COMPLETO-RECORRIDO (C6, C7, C7b) |
| 9 | W16 | justify a non-zero difference | `POST /inventory-intents/` + `POST /reconciliations/{id}/justify/` | justification linked to the discrepancy | — | NOT VERIFIED by replay; COMPLETO-AUTO (`web/src/inventory/allocation/reconciliation.test.tsx`) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts: `fld16.py`, `fld16b.py`.

- **Source:** `demo-courier-4`, open shift JOR-0272 (M-DEMO-02), seed assignment `770189c4…` (4 eggs `L-MER-WOLB-05`, received and signed). Reconciliation rev 2, frame `used 2, returned 0, difference 2`, discrepancy SD-0005.
- **C1:** `supplies.reconcile` (returned 2 to the origin, `expected_revision` 2) + `shift.close` (odometer 100012, note) in one batch → both `accepted`.
- **C2:** resend of the close → same `accepted`.
- **C3:** `incident.report` on the closed shift → `in_review captured_after_shift_close`.
- **C4:** bootstrap → `open_shift: null` (after three `429 sync_in_progress` retries, about 9 s).
- **C5:** `demo-supervisor-2` W16 list: 24 rows; the assignment's row carries `pending_returns`.
- **C6–C7:** intent 201 (`expected_revision` 3) → signature upload verified → accept 201 `{quantity: "2", revision: 4}`. The same intent again → 201 with the same acceptance id (idempotent).
- **C8:** W29 shift detail: `status: closed`, `odometer_close_km: 100012`, blockers `["unresolved_shift_review"]` (caused by C3).

## Lists, states and validations
- **W16:** server paging and filters `center`, `courier`, `date`, `assignment`, `pending_returns`, `created_at_from/before`, `ordering`. Non-zero differences offer "Open discrepancy" or "Justify". A return accept needs a quantity ≤ remaining and a signature (`use-return-accept.ts:12,54-58`).
- **Phone:** returned and shrinkage are decimals with ≤ 6 places. Shrinkage needs a catalog reason, a 10–1000 character text and an adopted photo (`reconciliation.ts:24-34`). An empty reconciliation is never sent; the server also rejects it (`empty_reconciliation`, `inventory/allocations/serializers.py:302`).
- **Server:** a stale `expected_revision` → `in_review supply_state_conflict`; shrinkage without evidence → `in_review supply_evidence_required` (`handlers.py:66-80`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network | close and reconcile stay queued; the local close holds (capture stopped) | `m-14.test.ts` "AC2/3: offline close survives cold SQLite reopen; retry keeps original UUID…" |
| Lost response | same UUIDs replay the stored result | C2, C7b |
| Session lost while closing | the draft is kept and the close is not published | `m-14.test.ts` "AC auth: lost admission retains the recoverable draft…" |
| Pending signature or evidence | reconcile and close wait, unrelated sync continues | `m-14.test.ts` "AC evidence dependency…" |
| Close rejected | capture does not resume | `m-14.test.ts` "AC2 location…rejected close cannot resume capture" |
| Assignment changed after download | reconcile goes to review (`supply_state_conflict`) | `handlers.py:66-67`; `test_inventory_allocations_b_10.py` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-14.test.ts`, `shift-close-bootstrap.test.ts`, `reopen-shift.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 18/18 pass |
| Web | `web/src/inventory/allocation/*.test.tsx` (`reconciliation.test.tsx`, `return-accept.test.tsx`) | `cd web && npx vitest run src/incidents src/operations src/inventory/allocation` | 162/162 pass (shared run) |
| Backend | `test_shift_events.py` (close, replay, odometer, foreign shift), `test_inventory_allocations_b_10.py`, `test_inventory_pending_returns_445.py`, `test_shift_api.py` | `pytest` in the wbflows api container, DB `wbf_b` | 338/338 pass (shared run) |

## Gaps found in this flow
- **FLD-16-G1:** the phone never declares usage (`used: []`, `mobile/src/features/shift-close/reconciliation.ts:74`). "Used" must come from server-side work sources, so P27 cannot explain a difference by usage. Blocks: no / no. Destination: backlog (owner question below).
- **FLD-16-G2:** P26/P27 rendering, photo, 130 % text and the native location stop were not run on the S24. Destination: #431.
- **Note:** a capture after the local close is held (`captured_after_shift_close`) and blocks W29 approval until a supervisor resolves it in W30 (FLD-17). The #431 script should warn the tester.

## Questions for the owner
1. Should the courier declare supplies used on P27, or is usage always derived from the day's captures?
