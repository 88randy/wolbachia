# INV-10: daily reconciliation and accepting returns (W16)

- **Roles:** supervisor (W16; `inventory.reconcile`), warehouse and admin also; courier declares returns and shrinkage on P27.
- **Goal:** for each courier delivery the supervisor sees assigned / used / returned / shrinkage / difference; a non-zero difference is justified (closing its `SD-` discrepancy) or left open, and physical returns declared on the phone are accepted with a handover signature.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server and web path. The phone close and the return accept are in [FLD-16](fld-16-close-shift.md) (C1–C8, not repeated). This file replays the W16 list filters and "Justify", which FLD-16 had not replayed (B1–B5). P26/P27 rendering is NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P27)
  participant API as API
  actor S as Supervisor (W16)
  C->>API: sync supplies.reconcile + shift.close (FLD-16)
  S->>API: GET /reconciliations/?courier&date&pending_returns&ordering
  alt difference not zero
    S->>API: POST /inventory-intents/ {kind: reconcile_justify, reconciliation_id, discrepancy_id, expected_revision, reason_code, reason}
    S->>API: POST /reconciliations/{id}/justify/ {intent_id}
    API-->>S: justification; SD-… closed
  end
  opt pending return
    S->>API: intent return_accept + signature upload + POST /reconciliations/{id}/returns/accept/ (FLD-16 C6-C7)
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P26/P27 | courier declares returns and closes | sync `supplies.reconcile`, `shift.close` | reconciliation revision +1, pending return | W16 | COMPLETO-RECORRIDO in FLD-16 (C1) |
| 2 | W16 `/inventory/reconciliations` | list and filter | `GET /reconciliations/?courier=&date=&pending_returns=&ordering=` (`allocation-query.ts:33-38`) | courier-2: 5 rows; `date=2026-11-25`: 6; `pending_returns=true`: 0 today; `pending_returns=bogus` → 400; warehouse also 200 | justify / accept | COMPLETO-RECORRIDO (B1, B1b) |
| 3 | W16 row | read the frame | same | planned 4, credited 4, used 2, returned 0, shrinkage 0, difference 2; `discrepancy_id` → `SD-0015` open | justify | COMPLETO-RECORRIDO (B2, B2b) |
| 4 | W16 "Justify" | reason "Other" without text | `POST /inventory-intents/` (`use-justify.ts:20-30`) | 400 `reason: blank` | — | COMPLETO-RECORRIDO (B3a) |
| 5 | W16 "Justify" | reason Other + text, then execute | `POST /inventory-intents/` → `POST /reconciliations/{id}/justify/` (`allocation-intent.ts:68`) | 201 justification + new frame; same intent → same justification; `SD-0015` `closed`; row `discrepancy_id: null` | — | COMPLETO-RECORRIDO (B3, B4, B4b, B5, B5b) |
| 6 | W16 return sheet | accept a declared return with signature | intent `return_accept` → upload → `POST /reconciliations/{id}/returns/accept/` | stock back at the origin | — | COMPLETO-RECORRIDO in FLD-16 (C6, C7) |
| 7 | W16 | "Open discrepancy" on a non-zero row | link to W14 `SD-…` (`inventory.reconcile`) | read only | — | COMPLETO-AUTO (`reconciliation.test.tsx`) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a3/r10.py`. Supervisor `demo-supervisor`, courier `demo-courier-2`.
- **B1:** filters as in step 2; ordering `-created_at` works.
- **B2:** reconciliation `f676dc05…` (delivery of 2026-11-25, 4 Wolbachia eggs), revision 2, difference 2, `SD-0015` open, reason `unexplained_difference`.
- **B3a:** `reason_code: other` with empty text → 400.
- **B3b:** an intent with `expected_revision` 1 (current 2) is accepted at preparation (201); it was not executed. The conflict is only checked on execution (NOT VERIFIED here).
- **B3–B5:** intent 201 → justify 201 `{justification, frame_id}`; same intent → same ids; `SD-0015` `closed` at 22:29 UTC; row no longer carries a discrepancy.

## Lists, states and validations
- W16: server paging and filters `center`, `courier`, `date`, `assignment`, `pending_returns`, `created_at_from/_before`, `ordering`; non-zero differences in red with "Open discrepancy" or "Justify" (`use-reconciliation-columns.tsx`).
- Justify: reason from catalog `void-reason` (write-off codes excluded), "Other" requires text; 10–1000 characters.
- Return accept: quantity ≤ remaining and a signature (FLD-16).
- "Used" comes from server work sources only; the phone sends `used: []` (FLD-16-G1).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Lost response | the same intent returns the stored justification / acceptance | B4b; FLD-16 C7b |
| Stale revision | conflict on execution; the web refreshes and keeps the draft | `reconciliation.test.tsx`; B3b (preparation only) |
| Session expired, permission revoked | no replay; action hidden | `follow-ups.test.tsx`, `reconciliation.test.tsx` |
| Phone offline at close | reconcile and close wait in the outbox | FLD-16 table |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/inventory/allocation/reconciliation.test.tsx` (9), `return-accept.test.tsx` (2), `follow-ups.test.tsx` (8) | `cd web && npx vitest run src/inventory/allocation` | 45/45 pass for the folder |
| Backend | `test_inventory_allocations_b_10.py`, `test_inventory_allocation_followups.py`, `test_inventory_pending_returns_445.py` | pytest in `wbflows-api-1`, DB `wbf_a` | 279/279 pass (shared run of 13 files, listed in INV-06) |
| Mobile | `m-14.test.ts`, `shift-close-bootstrap.test.ts`, `reopen-shift.test.ts` | see [FLD-16](fld-16-close-shift.md) | 18/18 there |

## Gaps found in this flow
- **INV-10-G1:** `pending_returns=true` returned no row today, so a #431 tester must first run FLD-16 (phone close with a return) to see the accept action. Blocks: no / no. Destination: #431 (script order).
- **INV-10-G2:** an intent with a stale revision is accepted at preparation and left behind unexecuted (B3b). Harmless (execution re-checks), but unexecuted intents accumulate. Blocks: no / no. Destination: backlog.
- Usage is never declared by the phone: FLD-16-G1 (owner question there).
- **Phone (NO VERIFICADO, #431):** P27 rendering and shrinkage photo, see FLD-16-G2.

## Data left on `wbflows`
- Justification on reconciliation `f676dc05…` (`demo-courier-2`, 2026-11-25); `SD-0015` closed.
- One unexecuted `reconcile_justify` intent (`96962e20…`).

## Questions for the owner
- None new (see FLD-16).
