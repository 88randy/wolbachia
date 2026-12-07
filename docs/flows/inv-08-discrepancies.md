# INV-08: discrepancies (W14)

- **Roles:** supervisor and admin close (`discrepancy.close`); warehouse reads only (`discrepancy.read`). `SD-` codes (courier supply discrepancies) open in W14 too but are closed from W16 (INV-10).
- **Goal:** a transfer discrepancy (`DIF-…`) shows what is missing or extra, what it holds, and is closed with a reason and one outcome per line. Last step of journey R1 ("close D-0042").
- **Priority:** P1.
- **Status:** PARCIAL. Close with `ack_missing` is COMPLETO-RECORRIDO (G2) and COMPLETO-AUTO. A discrepancy with an unknown extra cannot be closed (INV-07-G1). The design gives the close to the warehouse too, but the role cannot close (INV-08-G1).

## Diagram

```mermaid
sequenceDiagram
  actor S as Supervisor (W14)
  participant API as API
  S->>API: GET /discrepancies/?status=open&transfer=…&search=…
  S->>API: GET /discrepancies/{id}/  (lines, holds, transfer, receipt_event_id)
  alt every line is "missing"
    S->>API: POST /discrepancies/{id}/close/ {expected_revision, reason, evidence_ids, resolution.outcomes[ack_missing | recover_dest | return_origin]}
    API-->>S: 201 resolution event; status closed; hold released; transfer state resolved
  else an unidentified extra exists
    S->>API: same close
    API-->>S: 409 transfer_resolution_incomplete (needs a signed correction receipt)
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W14 `/inventory/discrepancies` | list and filter | `GET /discrepancies/?status=&transfer=&search=&ordering=` (`discrepancy-query.ts:59-80`) | `status=open` 2 rows (DIF-0001 seed, DIF-0002), `status=closed` 0, `status=bogus` 400 | detail | COMPLETO-RECORRIDO (D1, D1b) |
| 2 | W14 `/inventory/discrepancies/$code` | detail | `GET /discrepancies/{id}/` | lines (`missing` 3 with transfer line, `unidentified_extra` 1 with the scanned text), holds (lot at LOC-MER-07), transfer, receipt event | close | COMPLETO-RECORRIDO (D2); warehouse 200 (D2b) |
| 3 | W14 | warehouse tries to close | `POST /discrepancies/{id}/close/` (`discrepancy-command.ts:15`) | 403 | — | COMPLETO-RECORRIDO (D3); INV-08-G1 |
| 4 | W14 | reason shorter than 10 | same | 400 `void_reason_too_short {min_length: 10}` | — | COMPLETO-RECORRIDO (D3b) |
| 5 | W14 | close `DIF-0002` (missing + unknown extra) | same, `line_id` = discrepancy line id (`discrepancy-resolution.ts:34`) | 409 `transfer_resolution_incomplete`, with or without `ack_missing` on the extra | — | ROTO (G1, G1b; INV-07-G1) |
| 6 | W14 | close `DIF-0003` (missing only) with `ack_missing` | same | 201 `resolution` event rev 4; status `closed` rev 1; transfer `resolved`; hold released (LOC-MER-02 stock 4, no blocker); same body again → 200 same event | — | COMPLETO-RECORRIDO (G2, G2b–G3) |
| 7 | W14 | `recover_dest` / `return_origin` (new signature + photos) and `reference_signed_correction` | same | not replayed | — | COMPLETO-AUTO (`discrepancy-resolution.test.ts`, `discrepancy.test.tsx`, `test_inventory_transfers_106.py`) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a3/r1d.py`, `r1g.py`. Closer `demo-supervisor`.
- **D1–D2:** `DIF-0002` (from INV-07 R4) open, revision 0, two lines and one hold.
- **D3:** warehouse close → 403. Supervisor, reason "corto" → 400.
- **D4 / G1 / G1b:** `DIF-0002` → 409 `transfer_resolution_incomplete` three times (first run used transfer line ids by mistake; then discrepancy line ids with and without the extra). It stays open.
- **G2:** `DIF-0003` → 201, replay → 200 same event; detail `closed`; `?status=closed` lists it; transfer `WBF-T-B-CE96` `resolved`; the W30 review item held by its hold could then be accepted (INV-07 G5).

## Lists, states and validations
- Server paging, ordering `code|created_at`, search `code`, facets `status`, `transfer`, `lot`, `created_at_from/_before` (`backend/inventory/transfers/views.py:234-243`).
- Close rules: reason 10–1000 visible characters; outcomes must cover the full quantity of every line exactly once (`policy.py:130-144`); `recover_dest` / `return_origin` need the original dispatch and receipt events plus a new verified receiving signature and photos; extras only by a separate signed correction receipt. There is no client command id: replay uses discrepancy + revision + body digest.
- `ack_missing` writes no stock movement: the missing quantity stays debited at the origin.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Lost response | the same body returns the stored resolution | G2b; `discrepancy.test.tsx` "exact close retry" |
| Stale revision | 409, draft kept | `discrepancy-resolution.test.ts` |
| Permission missing | action hidden; server 403 | D3 |
| Session expired | no replay; draft kept | `transfer-session.test.tsx` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `discrepancy-resolution.test.ts` (5), `discrepancy.test.tsx` (3) | `cd web && npx vitest run src/inventory/transfers` | pass (part of 89/89) |
| Backend | `test_inventory_transfers_106.py` (four outcomes, rollback), `test_transfer_policy_106.py` (partition), `test_piece_discrepancy_codes_406.py` | pytest in `wbflows-api-1`, DB `wbf_a` | 279/279 pass (shared run of 13 files, listed in INV-06) |

## Gaps found in this flow
- **INV-08-G1:** `docs/web-screens.md` gives W14 to warehouse and supervisor, but the warehouse role has `discrepancy.read` only (`backend/inventory/transfers/permissions.py:13-17`; D3 403). Blocks integral test: no (use the supervisor). Blocks production: no. Destination: #431 (script) + owner question.
- **INV-08-G2:** a discrepancy with an unknown extra cannot be closed. See INV-07-G1 (new issue).
- **INV-08-G3:** `ack_missing` closes without any write-off record; the lost quantity only shows in the transfer history, not in W17. Blocks: no / no. Destination: owner question, then backlog.

## Data left on `wbflows`
- `DIF-0002` open (cannot be closed); `DIF-0003` closed with reason "Faltante confirmado en recepción (WBF replay)".

## Questions for the owner
1. Can the warehouse close transfer discrepancies, or only the receiving supervisor?
2. When a missing quantity is accepted as lost (`ack_missing`), should it also create a write-off (W17)?
