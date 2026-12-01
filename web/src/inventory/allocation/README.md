# Courier allocation, reconciliation and write-offs (W15-W17, W39, #153)

Routes: `/inventory/assignments` (W15), `/inventory/reconciliations` (W16),
`/inventory/write-offs` (W17) and `/lab/write-offs` (W39). Permissions come from
`GET /me/`: `inventory.allocate`, `inventory.reconcile`, `inventory.write_off` and
`bag.dispose` (W39). Forbidden controls are hidden, a missing center scope shows a
denial and no request is sent. Every screen remounts when the session/scope context
changes, so old results and drafts are dropped.

## Contract (B-10, generated client only)

- Reads: `/courier-assignments/suggestion/`, `/courier-assignments/`, `/reconciliations/`,
  `/write-offs/`; lists page, filter (`date`, `kind`) and order on the server through the URL.
- Writes are two idempotent steps: `POST /inventory-intents/` (declares evidence, carries the
  `command_id` and `expected_revision`), then the execute endpoint with `intent_id`
  (`/reconciliations/{id}/justify/`, `/courier-assignments/{id}/release/`, `/write-offs/`).
  `POST /courier-assignments/` is direct. The first command is frozen: only the explicit retry
  resends it; a confirmed rejection (409, 400...) releases it and the form keeps what was typed.
  Reauthentication never replays a write.
- W17 and W39 are the same `WriteOffForm`. A biological Lot or any Bag disposal needs a
  server-verified RPBI upload (B-04, reusing `TransferEvidence`); the submit stays disabled and
  names the blocker until it exists.
- The reconciliation equation is computed by the backend; the client only classifies it
  (`pending` = no signed receipt, never zero; `balanced`; `difference`) with sign, icon and text.
- Piece-tracked lots use the existing paginated location stock read, scoped to the selected lot
  and warehouse, with exact UUID filtering and server ordering. Each line selects one real Piece
  UUID and quantity one. Piece identifiers have no human code in the existing model. A conflict
  retains the selection; changing the warehouse clears it. Availability is checked again by
  the backend when saving/releasing the assignment, including active reservations.
  **Owner default:** planning does not reserve pieces; release does. Competing plans can
  select the same piece, and a stock conflict marks the affected line with its lot/piece.
  After a 409, refreshed saved lines are listed inline while the reviewed revision stays
  pinned. Only "Keep my draft" or "Load saved version" adopts the new revision; saving is
  blocked until that choice. Loading replaces local edits; keeping them is an explicit
  decision to apply them against the displayed saved changes.
- Write-offs hide voided facts by default (`include_voided=false`). The shared void dialog posts
  `{command_id,reason_code,reason}` directly to `/write-offs/{id}/void/?kind=lot|bag`, preserving
  the command on an uncertain retry. This appends an audit event rather than an inventory intent.
  Reason controls stay locked while pending or uncertain; explicit retry sends the original values.
  Included voided rows show the retained reason, author and time with strike-through styling.
  The confirmation names the original location whose stock a Lot void restores. Bag voids
  explain that only the record is corrected and the Bag remains disposed.
- Reconciliation's `discrepancy_code` opens `/inventory/discrepancies/<SD-code>`. W14 resolves
  the exact real supply discrepancy through `/supply-discrepancies/?code=...` and its detail read,
  under `inventory.reconcile`, including closed records. It is read-only; justification stays on
  W16. Transfer discrepancy lists and their independent permissions remain separate.

## Known limits (assumptions)

- The signature state is read from the signed receipt credit of the reconciliation frame, so it
  needs `inventory.reconcile`; otherwise it is shown as unavailable. The contract has no explicit
  "sent" state: "sent" only means a release succeeded in this session.
- Reasons use the organization's void-reason catalog (the backend resolves them there).
- RPBI evidence accepts the same PNG/JPEG images as transfer evidence.
