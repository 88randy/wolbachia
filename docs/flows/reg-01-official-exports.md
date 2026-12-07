# Flow REG-01: official exports (W57)

- **Roles:** regulatory (web W57 `/regulatory/exports`); admin also holds `export.run`; regulatory/admin read the receipts in W60 (`/export-log/`).
- **Goal:** export releases, readings or lab results for a date range as CSV/XLSX. The file has only effective, non-voided facts and respects blind QA. The RFC column is filled only under a live transfer authorization for the same recipient, purpose and exact center/quadrant. Every export leaves a receipt.
- **Priority:** P1.
- **Status:** PARCIAL. The backend contract is COMPLETO-RECORRIDO. Every 12-01 audit finding is fixed (see the table below), and `ExportsPage.test.tsx` passes 9/9. W57 never sends `purpose`, so it can never release an RFC, even with a valid authorization (G1). It also has no "include voided" option (G2).

## 12-01 audit findings, checked again

| Finding | Now | Evidence |
|---|---|---|
| Voided readings in exports | fixed: excluded by default; `include_voided=true` adds a `voided` column | E1, E2; `backend/privacy/exports.py:125`; `test_official_exports_121.py` |
| Voided count attempts in exports | fixed: count `void_fact` and voided source readings excluded by default | E3, E4; `exports.py:166-169` |
| Unpublished blind-QA counts in exports | fixed: `blind_visible_counts(actor, …)` runs before ordering and the limit, also with `include_voided` | E5 (admin, who holds `recount.create`, gets 0 rows; regulatory 157); `exports.py:166` |
| RFC released across purposes | fixed: a grant has one purpose (`uieb_shipment` only, DB constraint), and the resolver matches recipient + purpose + `rfc` + exact pair; no purpose → blank cell `rfc_not_authorized` | E7, E8; `exports.py:234-250`; `privacy/models.py:21-44`; `test_official_export_purpose_120.py` 9/9 |

## Diagram

```mermaid
sequenceDiagram
  actor G as Regulatory (W57)
  participant API as GET /api/v1/export/
  participant J as ExportJob (Celery)
  G->>API: dataset, file_format, date_from, date_to[, recipient_institution][, purpose][, include_voided]
  API->>API: export.run scope, effective sources, voids, blind QA, RFC grant check
  alt <= 10,000 rows
    API-->>G: 200 file (Cache-Control no-store) + ExportLog + numeric disclosures
  else more rows
    API-->>G: 202 {job_id, status_url}
    G->>J: GET /export-jobs/{id}/ (poll), /download/
  end
  G->>API: GET /export-log/ (W60 receipts)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W57 step 1–2 | choose dataset, format, dates | — (local) | — | 2 | COMPLETO-AUTO (`ExportsPage.test.tsx`) |
| 2 | W57 step 3 | optional recipient, download | `GET /export/` (`use-official-export.ts:50-61`) | file or 202 job; receipt | 3 | COMPLETO-RECORRIDO (E1–E5, E10) |
| 3 | W57 job panel | poll a large export, download | `GET /export-jobs/{id}/`, `/download/` (`export-job-query.ts`) | ready / failed / expired | — | COMPLETO-AUTO (`test_export_jobs_121.py` 19/19); not replayed: demo has fewer than 10,000 rows per day |
| 4 | W57 history / W60 | read receipts | `GET /export-log/` | dataset, range, recipient, rows, `rfc_rows_released`, actor | — | COMPLETO-RECORRIDO (E13) |
| 5 | W57 | RFC with authorization | `GET /export/?recipient_institution&purpose` | RFC cell filled only under a live grant | — | PARCIAL: backend proven by tests; the web never sends `purpose` (G1); no demo person has an RFC (G3) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script: `scratchpad/replay/b3/reg01.py`. It uses LAB-01/LAB-02 data: reading A (effective), reading D (voided by the courier), and bag A counts 37 (voided) and 41.

- **E1:** `demo-regulatory` readings 2026-12-07 → 200 `text/csv`, `Cache-Control: no-store`, 904 rows. Columns `id, recorded_at, epi_week, finding_code, paddle_present, has_eggs, operator_rfc, note`. A is present, D (voided) is absent.
- **E2:** `include_voided=true` → 906 rows, an extra `voided` column, and D with `voided=True`.
- **E3:** lab_results → 157 rows; bag A only `41` (ordinal 2).
- **E4:** lab_results `include_voided=true` → A rows `37 voided=True`, `41 voided=False`.
- **E5:** `demo-admin` (holds `recount.create`) lab_results → 0 rows for the day and 0 for 2026-11-01..12-07. Regulatory gets 157 for the same range.
- **E6/E7:** `/data-transfers/` → none. Readings with `recipient_institution=UIEB&purpose=uieb_shipment` → 0 RFC cells, every note `rfc_not_authorized`.
- **E8:** `purpose=research` → 400 `invalid_choice`. Reversed dates → 400 `date_to invalid`. Missing dates → 400 `required`.
- **E10:** `file_format=xlsx` → 200 spreadsheet MIME type, `no-store`.
- **E11:** the 11th export request within the hour (failed 400 requests count too) → 429 `throttled` ("available in 3595 seconds"): `THROTTLE_EXPORT_RATE` defaults to `10/hour` (`backend/config/settings/base.py:281`).
- **E12:** `demo-entomologist` → 403 `permission_denied`.
- **E13:** `/export-log/` → one receipt per export, with recipient, `row_count`, `rfc_rows_released: 0` and actor name.
- **Disclosure:** after the exports, `demo-regulatory` has 158 numeric disclosure receipts (LAB-02 D1). A later recount grant cannot make them blind again (decision 192).

## Lists, states and validations
- Required `dataset` (`releases|readings|lab_results`), `date_from`, `date_to` (inclusive, organization-local); `file_format` csv/xlsx; `purpose` is a closed choice.
- At most 10,000 rows in one response; more → 202 job; more than 50,000 → `too_many_rows` (`docs/official-exports.md`).
- W57 history uses server paging; the job panel polls only while the job is queued or running.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Permission revoked before a job runs | job fails `export_requester_unauthorized`; download 403 | `test_export_jobs_121.py` |
| Grant revoked or person changed during export | blank RFC, `rfc_not_authorized` | `test_official_exports_121.py` (FakeKms races) |
| Too many exports | 429 for up to an hour | E11 |
| Artifact older than 24 h | 409 `export_expired`; a new request regenerates it | `test_export_jobs_121.py` |
| Session expired | `reportSessionError`; nothing saved | `use-official-export.ts:72-73`; `ExportsPage.test.tsx` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/regulatory/exports/ExportsPage.test.tsx` | `cd web && npx vitest run src/regulatory/exports` | 9/9 pass |
| Backend | `test_official_exports_121.py` (14), `test_official_export_purpose_120.py` (9), `test_export_jobs_121.py` (19) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | 42/42 pass |

## Gaps found in this flow
- **REG-01-G1:** W57 never sends `purpose` (`web/src/regulatory/exports/use-official-export.ts:52-58`). The backend loads no grant without it (`backend/privacy/exports.py:248`), so the web export always has empty RFC cells, even when a live authorization exists for that recipient. Blocks integral test: yes for "export with RFC under an authorization". Blocks production: yes. Destination: #120 (checklist: W57 sends `purpose=uieb_shipment` when a recipient is chosen, or offers the purpose).
- **REG-01-G2:** W57 has no "include voided" option, although the API supports it (same file). Blocks: no. Destination: backlog.
- **REG-01-G3:** no demo person has an RFC (0 of 18 `Personnel` rows with `rfc_ciphertext`), so the positive RFC path cannot be replayed on the stack. Blocks integral test: yes for that step. Destination: #431 (checklist: a synthetic RFC on one test person plus one live grant).
- **REG-01-G4:** an exporter who holds `recount.create` (admin by default) silently gets an empty `lab_results` file, with no note that blind QA hid the rows (E5). Blocks: no (regulatory is the normal exporter). Destination: backlog, tied to LAB-02-G1.
- **REG-01-G5:** the 10/hour export throttle will hit a tester who runs the script several times (E11). Blocks: no. Destination: #431 (note in the script).
- **Data left on `wbflows`:** 7 ExportLog receipts by `demo-regulatory` (2026-12-07 22:50–22:52), 2 by `demo-admin`, and the related numeric disclosure receipts. No transfer authorization was created.

## Questions for the owner
- Is `uieb_shipment` the only purpose for which RFC may leave the system? The web needs to know which purpose to send.
- Should an admin's export of lab results bypass blind QA (the admin is not a field recounter), or stay blind?
