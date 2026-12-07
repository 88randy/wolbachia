# INV-07: reception at center (W13)

- **Roles:** center supervisor (W13; `transfer.receive`). Warehouse and admin also hold it.
- **Goal:** the receiver opens the dispatched transfer, scans what arrived, marks the missing quantity with a photo, signs, and confirms. Received stock is credited at the destination; any difference opens a discrepancy (W14, INV-08). Fourth step of journey R1 ("reception with missing papers").
- **Priority:** P1.
- **Status:** PARCIAL. Reception with a missing quantity is COMPLETO-RECORRIDO (R1–R4, E2) and COMPLETO-AUTO. One unknown label scanned during reception makes the discrepancy impossible to close and blocks every later receipt of that lot at that place (INV-07-G1).

## Diagram

```mermaid
sequenceDiagram
  actor S as Supervisor (W13)
  participant API as API
  S->>API: GET /transfers/?code=… then GET /transfers/{id}/
  loop each scan (USB/camera/typing)
    S->>API: GET /transfers/{id}/resolve-code/?code=&expected_revision=
    API-->>S: expected | ambiguous | unknown
  end
  S->>API: upload receiver signature + one photo per missing line
  S->>API: POST /transfers/{id}/receive/ {command_id, signature_upload_id, expected_revision, scanned[], missing[], evidence_ids[]}
  API-->>S: 201 receive (rev 3), destination credited, discrepancy_id when something is missing or extra
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W12 list → W13 `/inventory/transfers/$code` | open by human code | `GET /transfers/?code=`, `GET /transfers/{id}/` (`transfer-query.ts:39-46`) | state `dispatched`, rev 2, line 10 units; starts with zero received | scan | COMPLETO-RECORRIDO (R1) |
| 2 | W13 scanner | scan lot code, printed QR, unknown label | `GET /transfers/{id}/resolve-code/` (`use-reception-scanner.ts:95`) | `expected`, `expected`, `unknown`; old revision → 409 `transfer_revision_conflict` | count | COMPLETO-RECORRIDO (R2, R2b) |
| 3 | W13 | missing line without photo | `POST /transfers/{id}/receive/` | 400 `missing.0.evidence_ids: empty` | photo | COMPLETO-RECORRIDO (R3a) |
| 4 | W13 | biological lot, destination without today's readings | same | 409 `condition_slot_missing` at the destination; after two readings at the destination (`POST /lots/{id}/conditions/ {location_id}`) the same receipt → 201 | — | COMPLETO-RECORRIDO (R4, R4x) |
| 5 | W13 | confirm 7 of 10 + 3 missing with photo + 1 unknown extra, signed | same (`use-transfer-write.ts:26`, body `transfer-reception.ts:84-88`) | 201 `receive` rev 3 with `discrepancy_id`; destination stock 7; state `discrepancy`; same command → 200 same event | W14 | COMPLETO-RECORRIDO (R4, R4b, R4c, R4d) |
| 6 | W13 | clean case: 4 of 5 + 1 missing with photo | same | 201 + `DIF-0003`; closed in W14 → state `resolved` | W14 | COMPLETO-RECORRIDO (E2, G2) |
| 7 | W13 | next receipt of the same lot at a place that has an open discrepancy | same | 409 `transfer_discrepancy_hold`; the sync path goes `in_review transfer_safety_blocked` and is accepted in W30 once the hold is gone | — | COMPLETO-RECORRIDO (E2 first run, E5, G5); see INV-07-G1 |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a3/r1c.py`, `r1e.py`, `r1e0.py`, `r1f.py`, `r1g.py`. Receiver `demo-supervisor` (scope all centers).
- **R1–R2:** `WBF-T-BB4C97` found by code; `resolve-code` → `expected` for `WBF-L-03093F` and for `wbf:1:lot:<id>`, `unknown` for `WBF-UNKNOWN-1`; revision 1 → 409.
- **R3–R4:** missing without photo → 400. First signed receipt → 409 (`condition_slot_missing` at LOC-MER-07). Two readings at LOC-MER-07 → 201. Retry → 201 rev 3, `DIF-0002`. Same command → 200. Stock at LOC-MER-07: 7. State `discrepancy`.
- **E1:** the 7 units at LOC-MER-07 show `transfer_discrepancy_hold` (preparation stock and `GET /lots/{id}/?custody_location=`).
- **E2 (first run):** a second transfer of the same lot to LOC-MER-07 (`WBF-T-B-4ABD`) dispatched, then its receipt → 409 `transfer_discrepancy_hold`. It stays in transit.
- **E2 / G2 (to LOC-MER-02):** `WBF-T-B-CE96` 4 of 5 + 1 missing → `DIF-0003`; closed → `resolved`; LOC-MER-02 stock 4, no blocker.
- **E5 / G5 (sync):** admin phone `transfer.receive` for `WBF-T-S-A382` while `DIF-0003` was open → `in_review transfer_safety_blocked`; after the close, supervisor accepts the review item in W30 → 201; transfer `received`.

## Lists, states and validations
- Expected and received are shown apart; each piece counts once; unknown or foreign labels become uncredited `unidentified_extra` observations; ambiguous matches need an explicit choice (`transfers/README.md`).
- The receipt needs a verified signature; every missing line needs a verified photo; quantities are exact decimals; `expected_revision` guards against a concurrent change.
- Receipt also requires the destination to be safe for the lot: storage, insecticide-free rule, and the day's two condition readings at that place.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Lost response | same command → 200 same event | R4b; `transfer-session.test.tsx` |
| Session expired | no automatic replay; draft and scans kept | `transfer-session.test.tsx`, `reception-draft.test.ts` |
| Revision moved | resolve 409; queued labels dropped | R2b; `physical-scan.test.tsx` |
| Destination not safe | 409 with the blocker; draft kept | R4 |
| Upload pending or stale | action disabled until `verified` | `transfer-evidence.test.ts`, `transfer-evidence-binding.test.ts` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `physical-scan.test.tsx` (11), `transfer-reception.test.ts` (8), `reception-draft.test.ts` (1), `transfer-session.test.tsx` (14), `transfer-evidence*.test.ts` (9) | `cd web && npx vitest run src/inventory/transfers` | pass (89/89 in the transfers folders) |
| Backend | `test_inventory_transfers_106.py` (includes `test_extra_is_uncredited_and_signed_correction_closes_without_second_credit`), `test_transfer_policy_106.py` | pytest in `wbflows-api-1`, DB `wbf_a` | 279/279 pass (shared run of 13 files, listed in INV-06) |

## Gaps found in this flow
- **INV-07-G1:** one `unidentified_extra` scan (a stray or damaged label) turns the discrepancy into one that cannot be closed, and its hold blocks the lot at that place. An extra can only be resolved by `reference_signed_correction`, whose receipt line must carry the same lot code as the unknown text (`backend/inventory/transfers/resolutions.py:183-184, 250, 286-291`); `ack_missing` is accepted only on missing lines (`resolutions.py:186-187`) and the outcomes must cover every line (`policy.py:130-144`). Replay: `DIF-0002` → 409 `transfer_resolution_incomplete` with and without an outcome for the extra (G1, G1b); the 7 units at LOC-MER-07 stay on `transfer_discrepancy_hold` and the next transfer of that lot there cannot be received (E2). Blocks integral test: yes (if the tester scans any unknown label in W13). Blocks production: yes. Destination: new issue (give extras a disposition, e.g. "discard observation" with reason, or keep the hold off the credited stock).
- **INV-07-G2:** the destination needs that day's two condition readings before a biological receipt, and the reading can be posted for a lot that has not arrived yet (R4x). Blocks: no / no. Destination: #431 (script note) + owner question.
- **Phone (NO VERIFICADO, #431):** none; W13 is web only (camera scan in the browser is NOT VERIFIED on hardware).

## Data left on `wbflows`
- `WBF-T-BB4C97` with `DIF-0002` open (cannot be closed, see G1); `WBF-T-B-4ABD` dispatched and blocked; `WBF-T-B-CE96` resolved (`DIF-0003` closed); `WBF-T-S-A382` received (accepted review item).
- Receiver signatures and missing-line photos of `demo-supervisor`; condition readings at LOC-MER-07 and LOC-MER-02.

## Questions for the owner
1. What should happen to a label scanned at reception that matches nothing: ignore it with a note, or keep it as an open discrepancy?
2. Must a center record the lot's readings before it can receive it, or only after it is stored?
