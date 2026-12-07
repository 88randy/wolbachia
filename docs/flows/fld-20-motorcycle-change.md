# Flow FLD-20: courier changes motorcycle mid-shift; supervisor sees both uses (W29, W21)

- **Roles:** courier (mobile motorcycle change from home, `mobile/src/features/motorcycle-change/`), supervisor (W29 shift record, W21 motorcycle record, W30 for held events).
- **Goal:** when the motorcycle breaks down or has a flat tire, the courier ends the current use with its final odometer, picks a free motorcycle, enters its starting odometer and passes its safety checklist. The shift continues on the new motorcycle; fuel and distance follow it. A breakdown also stores a report in the same local transaction.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for the server and web read path. Mobile change screen is COMPLETO-AUTO (node tests) and NOT VERIFIED on the device. Finding FLD-20-G1: a decreasing final odometer holds the whole shift in review.
- **Shared steps:** shift open and checklist as in [fld-01-open-shift.md](fld-01-open-shift.md); fuel after the change as in [fld-12-fuel-load.md](fld-12-fuel-load.md).

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (motorcycle change)
  participant M as Phone (kv draft + outbox)
  participant API as API
  actor S as Supervisor (W29 / W21 / W30)
  C->>M: reason (catalog), from_odometer, new motorcycle, to_odometer, checklist (+ breakdown report)
  M->>API: sync shift.motorcycle_change {reason_code, note, from_motorcycle_code, from_odometer_km, to_motorcycle_code, to_odometer_km, to_checks}
  alt valid
    API-->>M: accepted -> use 1 ended, use 2 started; bootstrap open_shift on the new motorcycle
  else from_odometer below the use start
    API-->>M: in_review odometer_decreased -> every later event of the shift waits causal_parent_pending
    S->>API: W30 void (the phone never sends this; review cannot accept it)
  end
  S->>API: GET /shifts/{id}/ (W29 uses), GET /motorcycles/{id}/uses/ (W21)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | Home tile "Change motorcycle" (`HomeTiles.tsx:69`, route `motorcycleChange`) → `MotorcycleChangeScreen.tsx` | reason, odometers, picker, checklist | `GET /field/catalog/` (`motorcycle-change-reason`), bootstrap motorcycles | kv draft `motorcycle_change_draft`; local blocks per `domain.ts` | save | COMPLETO-AUTO (`motorcycle-change.test.ts` "a complete draft passes…", "a draft survives a restart…"); NOT VERIFIED on device |
| 2 | `ChangeSaved.tsx` | save | sync `shift.motorcycle_change` (+ breakdown report) | one local transaction, client UUID | sync | COMPLETO-AUTO ("a change is saved offline…", "a breakdown stores the change and the report in one transaction…"); server COMPLETO-RECORRIDO (X2, X4) |
| 3 | Home after sync | continue the shift | bootstrap | `open_shift` on M-DEMO-06, `current_start_km` 4931; fuel baseline follows | P22 | COMPLETO-RECORRIDO (X5); COMPLETO-AUTO ("after the change the shift, fuel baseline…") |
| 4 | W29 `/operations/shifts/JOR-0273` (`ShiftMotorcycleUses.tsx`, `shift-summary-facts.ts:6-7`) | supervisor reads both uses | `GET /shifts/{id}/` | uses [1, M-DEMO-03, 8124→8134], [2, M-DEMO-06, 4931, flat_tire] | — | COMPLETO-RECORRIDO (X5) + Vitest W29 17/17 |
| 5 | W21 motorcycle record (`fleet-uses-query.ts:26`) | supervisor reads the motorcycle | `GET /motorcycles/{id}/uses/` | M-DEMO-06 shows JOR-0273 seq 2; M-DEMO-03 seq 1 ended at 8134 | — | COMPLETO-RECORRIDO (X6) + Vitest fleet 53/53 |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a4/fuel_mc.py`, `w30_mc.py`, `fuel2.py`. Courier `demo-courier-3` on shift JOR-0273 (M-DEMO-03); `demo-courier-2`; supervisor `demo-supervisor`.

- **X1 (rejections):** same motorcycle → `rejected invalid_payload same_motorcycle`; wrong `from_motorcycle_code` → `invalid`; target M-DEMO-05 in use by another shift → `motorcycle_in_use`; reason Other without note → `note required`.
- **X2:** `from_odometer_km` 100 (use started at 8124) → `in_review odometer_decreased {previous_km, odometer_km, field}` (`backend/shifts/services.py:160-172`). The valid change sent next, and every later event of courier-3 (fuel, captures), went `in_review causal_parent_pending`.
- **X3:** W30 void of the X2 change → 200; W30 accept of the valid change (M-DEMO-03 → M-DEMO-06, `flat_tire`, from 8134, to 4931) → 201; then the held fuel on M-DEMO-06 accepted.
- **X4:** a fuel load naming M-DEMO-03 after the change → held; W30 accept → 409 mismatch; voided (see FLD-12).
- **X5:** fresh bootstrap → `open_shift` on M-DEMO-06, `current_start_km` 4931. `GET /shifts/{id}/` uses as in step 4.
- **X6:** `GET /motorcycles/{M-DEMO-06}/uses/` lists JOR-0273 seq 2; M-DEMO-03 lists seq 1 ended at 8134.
- **X7 (cross-center audit, `backend/fleet/README.md:117-122`):** `demo-courier-2` opened JOR-0277 on the freed M-DEMO-03 (center C-DEMO-01) while working quadrant Q-MER-03 (center C-DEMO-02) → `accepted`. The demo gives every courier an all-centers grant, so this is allowed by data, not by a code hole. The code check is fixed and tested: `test_shift_scope_201.py` 9/9 ("test_shift_open_uses_current_paired_sync_scope_without_disclosing_unavailable_motorcycles", "test_locked_out_of_scope_motorcycle_has_the_same_answer_as_an_unknown_code") and `test_fuel_scope_438.py` 8/8.

## Lists, states and validations
- Reasons from catalog `motorcycle-change-reason`: `breakdown`, `flat_tire`, `other` (Other needs a note; breakdown adds a report).
- Phone blocks (`domain.ts`, `mobile/src/features/motorcycle-change/README.md:16-20`): no reason, other without note, same motorcycle, blocked motorcycle, final odometer below the use start, incomplete checklist; a replacement odometer below the last known reading only warns.
- Server: `same_motorcycle`, `from_motorcycle_code`, `motorcycle_in_use`, `note`; `odometer_decreased` in review; `to_checks` accepts an empty list (`backend/shifts/payloads.py:63-65`, same as FLD-01-G1).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network / restart during the change | draft and outbox survive; resend keeps the UUID | `motorcycle-change.test.ts` "a draft survives a restart…", "a change is saved offline…" |
| Target motorcycle taken meanwhile | `motorcycle_in_use`, the phone shows the server rejection | X1 |
| Decreasing final odometer reaches the server | whole shift held until a supervisor voids it | X2, X3 (FLD-20-G1) |
| Fuel for the old motorcycle after the change | held, cannot be accepted | X4 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `motorcycle-change.test.ts` (23), `motorcycle-change-ui.test.ts` (2) | `cd mobile && node --experimental-strip-types --test test/<file>` | 26/26 pass |
| Web | W29 (17), `src/fleet` (53), W30 reviews (25) | `cd web && npx vitest run <paths>` | pass (part of 154/154) |
| Backend | `test_motorcycle_change_event_389.py` (32), `_review_389.py` (31), `_concurrency_389.py` (11), `_close_order_389.py` (6), `_fuel_siblings_389.py` (6), `_integration_389.py` (4), `test_motorcycle_use_api_389.py` (9), `test_shift_scope_201.py` (9) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (263/263 run + 9/9) |

## Gaps found in this flow
- **FLD-20-G1:** a change whose final odometer is below the use start is held `in_review odometer_decreased` (`backend/shifts/services.py:167-172`), not refused; as the causal parent it holds every later event of the shift (captures, fuel) until a supervisor voids it, and accepting it is impossible (review authorization turns it into `invalid_payload`). The mobile README says "the server refuses it". The phone blocks this case locally, so only a stale or foreign client reaches it. Blocks integral test: no. Production: no (low reach), but the field day stalls if it happens. Destination: backlog (refuse outright, or fix the README).
- **FLD-20-G2:** `to_checks` may be empty on the server (`backend/shifts/payloads.py:63-65`); only the phone enforces the checklist. Same as FLD-01-G1. Destination: as FLD-01-G1.
- **FLD-20-G3:** the cross-center audit (12-01) is fixed in code but cannot be seen in the demo, because the seed grants every courier all centers (X7). Blocks integral test: yes for proving the rule by hand. Destination: #431 (give one courier a single-center grant in the test script).
- **FLD-20-G4:** the courier's P33 history does not list motorcycle changes (known limit in `mobile/README.md`). Destination: backlog.
- **Phone (NO VERIFICADO, #431):** change screen, picker, checklist and breakdown report on the S24.

## Questions for the owner
- Should a courier be limited to the motorcycles of their own center, or is the all-centers grant in the demo the intended production setup?

## Data left on `wbflows`
- JOR-0273 (courier-3) now on M-DEMO-06 from 4931; the M-DEMO-03 use ended at 8134.
- JOR-0277 (courier-2) open on M-DEMO-03.
- W30 items voided: the `odometer_decreased` change, the fuel on the old motorcycle, the F2 receipt fuel and the F5 odometer fuel (FLD-12).
