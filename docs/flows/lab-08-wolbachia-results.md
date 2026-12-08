# Flow LAB-08: Wolbachia results (W40) and PCR batches at external laboratories (/lab/pcr)

- **Roles:** entomologist and coordinator (`pcr.read`, `pcr.manage`; Wolbachia rows also need `sample.result_create` and `sample.receive`), admin. Supervisor, warehouse, regulatory: 403.
- **Goal:** received samples get a Wolbachia result in W40, either in-house or from a PCR batch sent to an external laboratory. Batches also cover dengue (serotype, Ct). An invalid Wolbachia result is repeated and the previous attempt is kept. A valid result is locked, and the result feeds W54 prevalence.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for the API of the whole PCR life cycle and W40 (W40 receive and in-house results in [fld-11-sample-collect.md](fld-11-sample-collect.md)). UI NO VERIFICADO: neither W40 nor the five PCR screens have a Vitest test (G1).

## Diagram

```mermaid
sequenceDiagram
  actor E as Entomologist (/lab/pcr)
  participant API as API
  E->>API: POST /external-labs/ (or PATCH is_active)
  E->>API: GET /pcr-batches/eligible-samples/(facets/)
  E->>API: POST /pcr-batches/ {external_lab_id, targets[wolbachia,dengue], sample_ids, notes}
  E->>API: POST /{id}/ready/ -> /ship/ {tracking_number, carrier, evidence_id?} -> /receive/
  E->>API: GET /{id}/results-template/ (CSV) ; POST /{id}/results-preview/ {content}
  E->>API: POST /{id}/results/ {rows[]} (Wolbachia rows also record the W40 sample result)
  E->>API: POST /{id}/reports/ {upload_id PDF} ; POST /{id}/close/
  E->>API: undo {reason} (last step) / void {reason} (no results) / results/{rid}/void (dengue, invalid only)
  E->>API: GET /wolbachia-samples/?code=… (W40) -> result_status
```

## Steps

| # | Screen | Action | Endpoint (web caller) | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | `/lab/pcr` (`PcrListPage.tsx`) | list, filter status, search, include voided | `GET /pcr-batches/` (`pcr-api.ts:92`), `GET /pcr-batches/summary/` | rows, "in process / pending results" | new | COMPLETO-RECORRIDO (P0, Q16) |
| 2 | `/lab/pcr/labs` (`PcrLabsPage.tsx`) | add or deactivate a lab | `POST /external-labs/` (`use-lab-form.ts:33`), `PATCH /external-labs/{id}/` (`use-lab-toggle.ts:18`) | lab "WBF-B5 Laboratorio de prueba" | new | COMPLETO-RECORRIDO (P1) |
| 3 | `/lab/pcr/new` wizard (`use-pcr-wizard.ts:38`) | lab + targets, pick samples, review | `GET /pcr-batches/eligible-samples/(facets/)` (`pcr-api.ts:159,168`), `POST /pcr-batches/` | PCR-2026-0007, status `preparing` | record | COMPLETO-RECORRIDO (P2, P3) |
| 4 | `/lab/pcr/$code` (`PcrDetailPage.tsx`, `use-pcr-command.ts:40-80`) | ready → ship (tracking, carrier, receipt photo) → receive; undo with reason | `/ready/`, `/ship/`, `/receive/`, `/undo/` | events timeline | results | COMPLETO-RECORRIDO (P4–P7, Q12, Q13) |
| 5 | `/lab/pcr/$code/results` (`PcrResultsPage.tsx`, `use-csv-results.ts:57`) | download template, preview CSV, save rows | `GET /results-template/`, `POST /results-preview/`, `POST /results/` (`use-pcr-command.ts:92`) | `results_received`; W40 sample result written | report | COMPLETO-RECORRIDO (P8–P10, Q4, Q5) |
| 6 | record | attach PDF report, download it, close | `POST /reports/` (`use-pcr-command.ts:85`), `GET /reports/{id}/file/`, `POST /close/` | `closed` | — | COMPLETO-RECORRIDO (Q6–Q10) |
| 7 | W40 `/lab/results` | read the result per sample | `GET /wolbachia-samples/?code=` (`lab-lists.ts:114-125`) | WS-P0038 `positive`, WS-P0037 `invalid` then `negative` | W54 | COMPLETO-RECORRIDO (P15, Q5); in-house receive/result path in FLD-11 (W1–W3) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/b5/lab08.py`, `lab08b.py`. Web session `demo-entomologist-2`. The seed has 6 batches PCR-2026-0001..0006, one per state, and 3 labs.

- **P0:**
  - The list shows the 6 batches; `status=shipped` and `search=PCR-2026-0004` each return 1 row.
  - The summary is `{in_process 4, pending_results 2}`.
  - Coordinator 200; supervisor 403.
- **P1:** the lab is created → 201. An empty name → 400 `blank`.
- **P2–P3:**
  - There are 11 eligible samples, with quadrant facets.
  - With no samples → 400 `min_length`.
  - The batch with WS-P0038 and WS-P0037, targets wolbachia + dengue → 201 PCR-2026-0007.
  - The same sample in a second live batch → 409 `pcr_sample_unavailable`.
- **P4–P7:**
  - Ship before ready → 409 `pcr_transition_invalid`.
  - Ready → 200.
  - Undo with a 5-character reason → 400 `void_reason_too_short {min_length 10}`. Undo with a valid reason → `preparing`.
  - Ready again, then ship with tracking `WBF-B5-TRK-1` → `shipped`.
  - Results before receive → 409 `pcr_results_not_expected`. Receive → `received_by_lab`.
- **P8–P9:**
  - The template is a CSV with `muestra,objetivo,resultado,serotipo,ct`, one row per sample and target.
  - A Spanish CSV with `;` and a decimal comma previews `positivo`→`positive` and `24,5`→`24.50`.
  - Row errors come back per field: `quizas` → `pcr_outcome_invalid`, and `WS-NOPE` → an unknown sample. Nothing is written.
- **P10:** a serotype on a negative dengue row → 409 `pcr_results_invalid`. Four valid rows → 200 `results_received`. Close → 200 `closed`, without any report (G2).
- **P13/Q1–Q5:**
  - On a closed batch, a result void → 409 `pcr_batch_closed`. Undo of close → `results_received`. Void of the batch → 409 `pcr_batch_void_blocked`.
  - Void of the valid Wolbachia result → 409 `pcr_result_locked`.
  - The dengue result of WS-P0038 is voided and re-entered as negative.
  - The invalid Wolbachia result of WS-P0037 is repeated as negative, and W40 shows `negative` (P15 showed `invalid` before).
- **Q6–Q10:**
  - The PDF report upload is `verified`, and attaching it → 200.
  - The same upload again → 400 `pcr_file_already_used`. A PNG as a report → 400 `pcr_file_type_invalid`.
  - The download → 200 `application/pdf`, `attachment; filename="PCR-2026-0007-informe.pdf"`, `private, no-store`.
  - Close → `closed`.
- **Q11–Q17:**
  - PCR-2026-0008 is shipped with a PNG receipt, and the evidence download → 200 `image/png`.
  - Void → `voided`. A second void → 409 `pcr_batch_voided`.
  - The default list hides it, and `include_voided` shows it.
  - Its sample WS-P0035 is eligible again.

## Lists, states and validations
- **List:** server paging; filters `status`, `external_lab`, `search`, `shipped_from|to`, `include_voided`. The summary feeds the lab home.
- **States:** `preparing → ready_to_ship → shipped → received_by_lab → results_received → closed`, plus `voided`. `undo` reverts the last live step, but not a `results` step while results exist. `void` is refused once results exist.
- **Results:** outcome positive / negative / invalid. Serotype DENV-1..4 is allowed only on a dengue positive. Ct is 0–60. A valid Wolbachia result is locked; an invalid one is repeated. Dengue results can be voided and re-entered. A results write is all or nothing.
- **Files:** the report must be a PDF; the ship receipt can be PDF, JPEG or PNG. Both are verified and unbound, and each upload can be used once.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Wrong order of steps | 409 `pcr_transition_invalid` / `pcr_results_not_expected` | P4, P7 |
| Bad CSV | per-row errors, nothing written | P9; `test_lab_pcr.py::test_csv_preview_reports_row_errors_without_writing` |
| Wrong step recorded | undo with reason (≥ 10 characters) | P5, Q1 |
| Other organization | not visible, not usable | `test_lab_pcr.py::test_other_organization_cannot_see_or_use_batch` |
| Session expired or permission lost on the screen | NO VERIFICADO (no PCR / W40 Vitest) | G1 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | none for `web/src/lab/pcr/*` or `W40Page.tsx` | — | no test (G1) |
| Backend | `test_lab_pcr.py` (6: full flow, invalid repeated / valid locked, dengue void and undo rules, CSV preview, other org, insert-only SQL), `test_lab_samples_b_21.py` (19) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | 25/25 pass (part of a 161/161 run) |

## Gaps found in this flow
- **LAB-08-G1:** no Vitest test covers the PCR screens (`web/src/lab/pcr/`: list, labs, wizard, record, results/CSV) or W40 (FLD-11-G1). The API is proven, the screens are not. Blocks integral test: no (the tester walks them). Production: no. Destination: #431 (hardening pass).
- **LAB-08-G2:** a batch closes without any lab report (P10: close → 200 with `reports: []`). `transition_batch` only checks that every result exists (`backend/lab/pcr/services.py:243-244`). The report can be attached after closing. Blocks: no. Destination: owner question.
- **LAB-08-G3:** `/pcr` routes have no W code in the screen inventory (`docs/flows/inventory.md` §3, "Routes with no W code"), so the #431 script cannot cite them by code. Blocks: no. Destination: backlog (add to `docs/web-screens.md`).

## Questions for the owner
- Must a PCR batch have the laboratory's signed report (PDF) before it can be closed?
- Who manages the external laboratory list: only the entomologist and the coordinator, or also the admin?

## Data left on `wbflows`
- External lab "WBF-B5 Laboratorio de prueba".
- PCR-2026-0007 (closed):
  - WS-P0038: Wolbachia positive (Ct 24.5); dengue positive DENV-2 (Ct 30, voided), then negative.
  - WS-P0037: Wolbachia invalid, then negative; dengue negative. One PDF report.
- PCR-2026-0008 (voided) with WS-P0035, shipped with a PNG receipt.
- W40 / W54 now count WS-P0038 positive and WS-P0037 negative.
