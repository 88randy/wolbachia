# Flow FLD-11: courier collects a Wolbachia sample (P20), the lab receives it and records a result (W40), prevalence shows it (W54)

- **Roles:** courier (mobile P20), entomologist (web W40 `/lab/results`: `sample.read`, `sample.receive`, `sample.result_create`; W54 `/dashboards/prevalence`: `analytics.wolbachia.read`).
- **Goal:** from one of their own effective sources (a reading or release they captured, or a scoped lot) the courier collects a sample with a typed code, origin, method version, GPS and an optional photo. The lab receives it, records one or more attempts (invalid → repeat → valid positive/negative) and the result enters the prevalence dashboard.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for the server path and W54. W40 screen: API calls replayed, but the screen has no Vitest test (NO VERIFICADO for the UI). Mobile P20 is COMPLETO-AUTO (node tests) and NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P20)
  participant M as Phone (SQLite draft + outbox)
  participant API as API
  actor E as Entomologist (W40 / W54)
  API-->>M: bootstrap sample_capture {methods[], sources[], receipts[]}
  C->>M: P20: source, origin (catalog sample-origin), code, photo (if required), GPS
  M->>API: upload photo, then sync sample.collect {sample_id, code, origin_code, method_version, source_ref, other_text, evidence_ids}
  API->>API: own effective source in scope, origin active, verified Wolbachia method, GPS present, code unused
  API-->>M: accepted -> WolbachiaSample (or rejected sample_inaccessible / sample_state_conflict / invalid_payload)
  E->>API: GET /wolbachia-samples/?… ; POST /{id}/receive/ {command_id}
  E->>API: POST /{id}/results/ {command_id, status, result, method_version, repeat_of?}
  API-->>M: next bootstrap: receipts[] clears the phone's "deliver to lab" reminder
  E->>API: GET /dashboards/prevalence/?date_from&date_to ; GET /wolbachia-samples/?dashboard=prevalence&…
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | (background) | phone downloads capture config | `GET /field/bootstrap/` (`sample_capture`) | 1 verified method, 18 sources (reading, lot, release), 71 receipts | P20 | COMPLETO-RECORRIDO (S0) |
| 2 | P20 (`features/samples/P20Screen.tsx`) | source, origin, code, photo, GPS | none (local) | durable draft; Other needs text; photo when the origin requires it | sync | COMPLETO-AUTO (`m-10-samples.test.ts` "P20 saves offline with real adopted evidence and fresh GPS…"); NOT VERIFIED on device |
| 3 | (background) | photo + event | `/field/uploads/` ×3, sync `sample.collect` | sample `WS-A4-712FF` from reading Q-MER-04-B2-P4 | W40 | COMPLETO-RECORRIDO (C2) |
| 4 | W40 `/lab/results` | list, receive | `GET /wolbachia-samples/?page&page_size&center?` (`web/src/lab/lab-lists.ts:119`), `POST /wolbachia-samples/{id}/receive/` (`LabRowActions.tsx:44`) | receipt with receiver and time | result | API COMPLETO-RECORRIDO (W1, W2); UI NO VERIFICADO (no Vitest for `W40Page.tsx`, G1) |
| 5 | W40 | record attempts | `POST /wolbachia-samples/{id}/results/` (`RecordResultDialog.tsx:30`, sends `repeat_of` after an invalid attempt) | attempt 1 invalid, attempt 2 valid positive | W54 | API COMPLETO-RECORRIDO (W3); UI NO VERIFICADO |
| 6 | (background) | phone learns the reception | bootstrap `sample_capture.receipts[]` | reminder cleared | — | COMPLETO-RECORRIDO (C4) + `m-10-samples.test.ts` "…only an exact genuine receipt clears its durable lab reminder" |
| 7 | W54 `/dashboards/prevalence`, `/prevalence/samples` | prevalence and drill-down | `GET /dashboards/prevalence/?date_from&date_to`, `GET /wolbachia-samples/?dashboard=prevalence&…` (`prevalence-samples-query.ts:113`) | sample counted as positive | — | COMPLETO-RECORRIDO (P1) + Vitest `src/dashboards/prevalence` 20/20 |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a4/smp.py`. Courier `demo-courier-3`, shift JOR-0273; `demo-entomologist` web session.

- **S0:** `sample-origin` = ovitrap-paddle, other (Other); neither requires a photo in the seed.
- **C1 (rejections):** no GPS → `rejected invalid_payload` (empty params); a reading of `demo-courier-2` → `sample_inaccessible`; origin Other without text → `invalid_payload`; unknown origin → `sample_inaccessible`.
- **C2:** photo 201/204/200 `verified`; `sample.collect` → `accepted`; same UUID again → same `accepted`; same human code with a new `sample_id` → `rejected sample_state_conflict`.
- **W1:** `GET /wolbachia-samples/?code=WS-A4-712FF` → 1 row, `receipt null`, `result_status missing`. Lab home "pending results" (`?pending_result=true&page_size=1`) → count 36. Courier and supervisor (no `sample.read`) → 403.
- **W2:** a result before reception → 409 `sample_state_conflict`. `receive` → 200 with receipt; same `command_id` again → the same receipt; a new `command_id` → 409.
- **W3:** `status invalid` with a result → 400 `sample_result_status`; invalid attempt → 200 (revision 1); a valid result without `repeat_of` → 409; valid positive with `repeat_of` = the invalid attempt → 200 (revision 2); row now `result_status positive`.
- **C3:** courier `record.void` of the received sample → `rejected sample_void_blocked`.
- **C4:** fresh phone bootstrap: `sample_capture.receipts` contains the sample.
- **P1:** `GET /dashboards/prevalence/` (last 30 days) → 59.1 % (117/198), exclusions listed; drill-down by code → the sample as positive; a window over 366 days → 400 `range_too_long`.

## Lists, states and validations
- **W40:** server paging (`LIST_PAGE_SIZE`), filters in the URL, active center sent when set (`lab-lists.ts:69-76`); actions hidden without `sample.receive` / `sample.result_create`; voided samples have no actions (`LabRowActions.tsx`).
- **W54:** both dates required (no query without them), ≤ 366 days, numbers link to the filtered drill-down.
- **Phone validations:** downloaded snapshot only (no capture without it); code 1–50 characters; origin from the catalog; Other needs text; photo when the origin asks; fresh GPS.
- **Server validations** (`backend/lab/samples/services.py:80-131`): source in scope for `field_event.sync` and `sample.collect`, own reading/release, effective and not later than the capture; origin active in the event's catalog version; method verified and current; GPS required; code and id unused. Reception once; results only after reception; `repeat_of` must name the latest invalid/disputed attempt.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network / lost acknowledgement | saved offline; retry sends the original UUID | `m-10-samples.test.ts` "P20 saves offline… retries the original UUID after lost acknowledgement" |
| Camera returns after an edit or profile change | stale result discarded | `m-10-samples.test.ts` "P20 a launched photo privately completes under local lock…" |
| Config or method no longer valid | capture refused locally; server reviews `sample_configuration_unavailable` | `m-10-samples.test.ts` "samples require original and current verified exact method…"; `test_sample_capture_139.py` |
| Two lab users receive at once | one receipt; the other gets 409 | W2; `test_lab_samples_b_21.py` |
| Void after reception | blocked | C3; `test_sample_void_425.py` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-10-samples.test.ts`, `sample-domain.test.ts`, `sample-projection.test.ts`, `sample-store.test.ts`, `sample-ui.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 24/24 pass |
| Web | `src/dashboards/prevalence` (20), `src/lab/trace/sample-origin.test.tsx` (2), `src/area-home/area-homes.test.tsx` (6) | `cd web && npx vitest run <paths>` | 28/28 pass |
| Backend | `test_lab_samples_b_21.py` (19), `test_sample_capture_139.py` (6), `test_sample_source_status_360.py` (2), `test_sample_void_425.py` (7) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | 34/34 pass (part of a 263/263 run) |

## Gaps found in this flow
- **FLD-11-G1:** W40 has no Vitest test: nothing exercises `web/src/lab/W40Page.tsx`, `LabRowActions.tsx` (receive) or `RecordResultDialog.tsx` (invalid → repeat). The API is proven; the screen is not. Blocks integral test: no (the tester walks it). Destination: #431 (add to the hardening pass).
- **FLD-11-G2:** the sample code is free text typed by the courier (`mobile/src/features/samples/domain.ts:107`); the label endpoints `GET /wolbachia-samples/{id}/labels/` and `/label-prints/` exist but no screen calls them (inventory orphan list). A typo or a reused paper code is only caught as `sample_state_conflict`. Blocks: no. Destination: #454 (label lifecycle) as a checklist item.
- **FLD-11-G3:** rejection codes are imprecise for the phone: an unknown origin answers `sample_inaccessible` (`backend/lab/samples/services.py:63-64`) and missing GPS answers `invalid_payload` with no field (`services.py:113-114`). Blocks: no (the phone validates both first). Destination: backlog.
- **Phone (NO VERIFICADO, #431):** P20 camera and GPS on the S24; the "deliver to lab" reminder clearing after reception.

## Questions for the owner
- Should sample codes come from printed labels (scan) instead of being typed on the phone?

## Data left on `wbflows`
- Sample `WS-A4-712FF` (courier-3, reading Q-MER-04-B2-P4) received by `demo-entomologist`, attempts: invalid, then valid positive. It now counts in W54.
- Rejected `sample.collect` events and one rejected `record.void` of courier-3.
