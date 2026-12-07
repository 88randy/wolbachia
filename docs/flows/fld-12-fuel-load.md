# Flow FLD-12: courier records a fuel load (P22), the supervisor sees it in W21

- **Roles:** courier (mobile P22 from the operational-shift home), supervisor (web W21 motorcycle record, fuel tab; W30 for reviewed loads). Needs `motorcycle.read` to read fuel loads.
- **Goal:** the courier records litres, amount (MXN), odometer, full or partial refill and a receipt photo against the motorcycle of the open shift. The server attributes the load to the motorcycle use at the device time, computes efficiency against the previous full refill and sends outliers or a lower odometer to review.
- **Priority:** P2.
- **Status:** PARCIAL. The server path and the W21 list are COMPLETO-RECORRIDO, but W21 cannot show the receipt photo (FLD-12-G1, still true after the 2026-12-01 audit). Mobile P22 is COMPLETO-AUTO (node tests) and NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P22)
  participant M as Phone (SQLite draft + outbox)
  participant API as API
  actor S as Supervisor (W21 / W30)
  C->>M: litres, amount, odometer, full refill?, receipt photo (optional, retake allowed)
  M->>API: upload receipt (POST /field/uploads/, PUT, finalize)
  M->>API: sync fuel.load {motorcycle_id (code), litres, amount, currency, odometer_km, receipt_upload_id, is_full_refill}
  API->>API: motorcycle in the courier's center scope, own shift, motorcycle use at device_time
  alt in range
    API-->>M: accepted -> FuelLoad (efficiency ok / unavailable, receipt_pending true without a verified receipt)
  else outlier or lower odometer
    API-->>M: in_review fuel_efficiency_review / odometer_decreased -> W30
  else
    API-->>M: rejected (fuel_motorcycle_mismatch, shift_not_open, invalid_payload); record.void -> fuel_event_not_voidable
  end
  S->>API: GET /fuel-loads/?motorcycle=…&ordering&page&page_size
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P22 (`features/fuel/P22Screen.tsx`) | quantities, full refill, receipt photo / retake | none (local) | durable draft pinned to the shift's motorcycle code; receipt optional ("pending") | sync | COMPLETO-AUTO (`fuel-domain.test.ts` "M11 event pins original shift motorcycle code and declares only the retained receipt", `m-11.test.ts`, `fuel-ui.test.ts`); NOT VERIFIED on device |
| 2 | (background) | receipt upload + event | `/field/uploads/` ×3, sync `fuel.load` | `FuelLoad` with `receipt_upload_id`, `receipt_pending false` | W21 | COMPLETO-RECORRIDO (F2, F7) |
| 3 | W21 `/motorcycles/M-DEMO-06`, fuel tab | supervisor reads loads | `GET /fuel-loads/?motorcycle&efficiency_status?&courier?&date_from?&page&page_size&ordering` (`web/src/fleet/fleet-history-query.ts:28-41,66`) | odometer, litres, efficiency, receipt reference | — | COMPLETO-RECORRIDO (F7) + Vitest `src/fleet` 53/53; receipt photo not shown (G1) |
| 4 | W30 | outlier or lower odometer | `POST /review-items/{id}/accept/` or `/void/` | provisional load accepted, or voided | — | COMPLETO-RECORRIDO (D5, D6) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a4/fuel_mc.py`, `w30_mc.py`, `fuel2.py`. Courier `demo-courier-3`, shift JOR-0273 on M-DEMO-03 (highest km 8124), later on M-DEMO-06 (FLD-20).

- **F1 (rejections):** currency `mxn` → `invalid_payload {currency: invalid}`; litres 0 → `{litres: min_value}`; a motorcycle not in the shift (M-DEMO-06) → `fuel_motorcycle_mismatch`; unknown code `M-NOPE-99` → also `fuel_motorcycle_mismatch` (G4).
- **F2:** receipt photo 201/204/200 `verified`; full refill at 8130 km with receipt → `in_review fuel_efficiency_review` with `efficiency_km_l 716.8` against the previous full refill at 4546 km (seed history gap, G3). Same UUID → same result.
- **F3–F4:** a partial load without receipt → `accepted` (`receipt_pending true`, efficiency `unavailable`); a full refill 2 km later → `accepted`, efficiency `unavailable` (the F2 baseline is still in review).
- **F5:** odometer 8074 (< 8124) → `in_review odometer_decreased`. **F6:** `record.void` of a fuel load → `rejected fuel_event_not_voidable`.
- **D5:** accepting the F2 review in W30 later → 409 `review_blocked fuel_context_changed` (G2); voided. **D6:** F5 voided.
- **F7 (after the FLD-20 change):** the accepted load on M-DEMO-06 has `receipt_upload_id` and `receipt_pending false`. `GET /attachments/{receipt}/download/` as `demo-supervisor` → 200 `image/png`; as `demo-warehouse` → 404; `GET /fuel-loads/` as warehouse → 403.
- **Center scope (12-01 audit, `backend/fleet/README.md:117-122`):** the code now checks the motorcycle's center against the courier's `field_event.sync` grant before and after the lock (`backend/fleet/fuel_services.py:29-36`), proven by `test_fuel_scope_438.py`. In the demo every courier has an all-centers grant, so it cannot be seen live (see [fld-20-motorcycle-change.md](fld-20-motorcycle-change.md), G4).

## Lists, states and validations
- **W21 fuel tab:** server paging, ordering `event__device_time`, `odometer_km`, `efficiency_km_l`; filters efficiency status, courier, dates; provenance (baseline link, receipt "attached" or "pending", device/server times, rules and catalog versions, threshold provenance) in a collapsible block (`FleetFuelFacts.tsx`).
- **Phone validations:** positive quantities, MXN, odometer; full refill explicit; a lower odometer only warns; Save never waits for the receipt upload.
- **Server validations:** strict payload (`backend/fleet/payloads.py:11-18`); motorcycle known, in scope, the one in use at `device_time`; own shift open (or a reviewed historical use); efficiency between `fuel_efficiency_min_km_l` 15 and `_max_km_l` 60 against the previous accepted full refill; odometer not below the motorcycle's highest.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network | saved offline; the receipt and event wait for each other; retry sends the original UUID | `fuel-authority.test.ts` "fuel receipt claim and retry wait for exact enrollment…", "fuel dependencies retain sending and parked predecessors…" |
| Close sent before an earlier fuel load | close waits for the fuel answer | `fuel-authority.test.ts` "close JSON cannot overtake an earlier same-shift fuel retry…" |
| Opening still unanswered | fuel waits for the opening receipt | `fuel-authority.test.ts` "fuel JSON waits for its retried shift opening receipt…" |
| Motorcycle center scope lost | `motorcycle_unknown`, nothing written | `test_fuel_scope_438.py::test_fuel_rejects_lost_current_center_scope_without_writing_or_disclosing` |
| Correction | not possible from the phone (`fuel_event_not_voidable`) | F6 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-11.test.ts`, `fuel-authority.test.ts`, `fuel-domain.test.ts`, `fuel-editor.test.ts`, `fuel-ui.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 23/23 pass |
| Web | `src/fleet` (W20 13, W21 20, actions 11, session 8, create 1) | `cd web && npx vitest run src/fleet` | 53/53 pass |
| Backend | `test_fleet_b_05.py` (12), `test_fleet_fuel_rules.py` (3), `test_fleet_payloads.py` (14), `test_fuel_scope_438.py` (8) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | 37/37 pass (part of a 263/263 run) |

## Gaps found in this flow
- **FLD-12-G1 (12-01 audit, still open):** W21 cannot show the fuel receipt photo. `ReceiptReference` renders only the text "Receipt attached" / "Receipt pending" (`web/src/fleet/FleetFuelFacts.tsx:18-26`), while the API serves the image to the supervisor (`GET /attachments/{id}/download/` → 200, F7) and W21 already has a download component for faults (`FleetEvidenceDownload.tsx:48`). Blocks integral test: no. Production: yes for auditing fuel spending. Destination: backlog (small: reuse `FleetEvidenceDownload`).
- **FLD-12-G2:** a fuel load held in efficiency review cannot be accepted once a later load of the same motorcycle is accepted: `review_blocked fuel_context_changed` (D5). The only way out is void, so a real load with its receipt drops out of the metrics. Blocks: no. Destination: owner question.
- **FLD-12-G3:** demo seed data: M-DEMO-03's fuel history ends at 4546 km while its shifts reach 8124 km, so the first full refill compares 3584 km over 5 L (716.8 km/L) and goes to review. Blocks integral test: yes for a clean fuel step on M-DEMO-03. Destination: #431 script (use a motorcycle whose fuel history matches its odometer, e.g. M-DEMO-06).
- **FLD-12-G4:** an unknown motorcycle code answers `fuel_motorcycle_mismatch` from the review boundary precheck (`backend/reviews/boundaries.py:378-386`), so the handler's `motorcycle_unknown` (`backend/fleet/fuel_services.py:32-33`) is only reached for a known code out of scope. Not a leak; only the message differs. Blocks: no. Destination: backlog.
- **FLD-12-G5:** a load accepted from review stays `provisional: true` forever (`fuel_services.py:159,172`, `provisional=bool(ctx.review_code …)`); W21 then shows "provisional" on an accepted load (F7 list). Blocks: no. Destination: backlog.
- **Phone (NO VERIFICADO, #431):** P22 receipt camera and retake on the S24.

## Questions for the owner
- Must the receipt photo be required for every fuel load? Today the phone and the server accept a load without it (`receipt_pending`).
- When an efficiency outlier waits in review and a later load is accepted, should the first one still be acceptable?

## Data left on `wbflows`
- M-DEMO-03: two accepted loads of courier-3 at 8131 km (partial, no receipt) and 8132 km (full, no receipt); two voided reviewed loads (8130 km with receipt, 8074 km).
- M-DEMO-06: one accepted load at 4935 km with receipt (`provisional`); one voided load naming M-DEMO-03 after the change.
- Rejected `fuel.load` and `record.void` events of courier-3.
