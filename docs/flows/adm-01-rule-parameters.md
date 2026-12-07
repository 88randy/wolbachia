# Flow ADM-01: versioned rule parameters and entomology bands (W62), reaching the phone

- **Roles:** admin (web W62 `/settings/rule-parameters`, `/settings/rule-parameters/$key`, `/settings/entomology-bands`); courier phone (rules snapshot); every office profile reads values in force (`rule_parameter.read`).
- **Goal:** the admin adds a parameter version with a reason and an effective date (today or a future date, never the past). A scheduled version can be voided before it takes effect. The phone downloads the values in force with an ETag, learns `next_change_at`, and refreshes at that moment. The server revalidates every event against the version in force. Entomology bands (ICP/IRP/Breteau) are append-only versions read by W53.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for rule parameters, web and phone snapshot: API replay, W62 Vitest 94/94 and mobile node tests. The bands API is COMPLETO-RECORRIDO, but the bands screen is NO VERIFICADO: it has no Vitest (G1).

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W62)
  participant API as /api/v1
  actor P as Phone (courier)
  A->>API: GET /rule-parameters/?search&ordering&page, /rule-parameters/{key}/
  A->>API: GET /rule-parameters/{key}/versions/?include_voided
  A->>API: POST /rule-parameters/{key}/versions/ {value, effective_from (local date), reason}
  P->>API: GET /field/rules/ (If-None-Match: "old version")
  API-->>P: 200 new version, parameters in force, next_change_at
  P->>P: scheduleDueRefresh(next_change_at) -> refresh bundle
  A->>API: POST /rule-parameters/{key}/versions/{id}/void/ {reason_code, reason} (scheduled only)
  A->>API: GET/POST /entomology-band-versions/ {metric, protocol, bounds, effective_from}
  Note over API: W53 response carries bands in force
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W62 list | list parameters with value in force | `GET /rule-parameters/` (`rules/rules-query.ts`) | 28 parameters | 2 | COMPLETO-RECORRIDO (P1) |
| 2 | W62 parameter | history, statuses `scheduled/in_force/superseded/voided` | `GET /rule-parameters/{key}/versions/` | rows | 3 | COMPLETO-RECORRIDO (P1, P8) |
| 3 | W62 new version | value + local date + reason | `POST /rule-parameters/{key}/versions/` (`create-version.ts`) | version `in_force` (today = now) or `scheduled` (00:00 local) | 4 | COMPLETO-RECORRIDO (P3–P5) |
| 4 | phone (background) | download rules | `GET /field/rules/` with ETag | new `version`, `version_id`, `next_change_at` | 5 | COMPLETO-RECORRIDO (P2, P6); phone storage COMPLETO-AUTO |
| 5 | phone | refresh when the scheduled version starts | `scheduleDueRefresh` (`mobile/src/features/day/use-day-refresh.ts:36-52`) | bundle and rules re-downloaded | — | COMPLETO-AUTO (`m-06.test.ts` "AC refresh: distant next-change deadlines…"); on device NO VERIFICADO (#431) |
| 6 | W62 void | void a scheduled version | `POST …/versions/{id}/void/` | status `voided`; `next_change_at` cleared | — | COMPLETO-RECORRIDO (P7, P8) |
| 7 | W62 bands | create a band version per metric | `GET`/`POST /entomology-band-versions/` (`rules/entomology-bands-query.ts`) | revision n; W53 `bands` when in force | DSH-01 | API COMPLETO-RECORRIDO (B1–B6); screen NO VERIFICADO (G1) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts: `scratchpad/replay/b3/adm01.py`, `adm01b.py`, `band_withdraw.py`. Parameter used: `reminder_minutes_before_end`, always with its current value 60, so nothing changed behaviour for other agents.

- **P1:** `demo-admin` → 28 parameters. The parameter: 60 min, range 5..180, one seed version `in_force`.
- **P2:** `demo-courier-6` `GET /field/rules/` → version `b6db48cf…`, equal to the bootstrap `rules_version`; `next_change_at: null`.
- **P3:** date 2026-12-01 → 400 `effective_from_in_past`. Value 9999 → 400 `out_of_range {min 5, max 180}`. Date 2028-01-01 → 400 `effective_from_too_far`. No reason → 400 `required`. `demo-supervisor` → 403.
- **P4:** effective 2026-12-07 → 201 `in_force`, `effective_from` = request time (not retroactive).
- **P5:** effective 2027-01-15 → 201 `scheduled`, `2027-01-15T06:00:00Z` (00:00 America/Merida). The same date again → 400 `duplicate_effective_date`.
- **P6:** phone with `If-None-Match` of the old version → 200, new version `61676706…`, `next_change_at 2027-01-15T06:00:00Z`, and the parameter's `version_id` equals the P4 version. With the new ETag → 304.
- **P7:** void the in-force version → 409 `version_not_scheduled`. Void without `reason_code` → 400. Void the scheduled one (`data-entry-error`) → 200 `voided`.
- **P8:** phone after the void: `next_change_at: null`, version changed. History with voided: 3 rows (`voided`, `in_force`, `superseded`). Default history: 2.
- **B1–B6:** bands list empty (OP07: no values seeded). A band with a gap (10→12) → 400 `invalid_band_bounds`. ICP low 0–10 / moderate 10–30 / high 30+ from 2027-06-01 → 201 revision 1. `demo-entomologist` `GET /entomology-band-versions/` → 403. W53 `bands` now `[]` (not in force yet). `/field/rules/` does not include bands (they are an office classification). An empty version on the same date → 201 revision 2, which withdraws revision 1.

## Lists, states and validations
- Server search/filter/order (`key`, `unit`, `value_type`, `effective_from`), history `status` filter, `include_voided=false` by default (`backend/rules/README.md`).
- Versions are insert-only (DB trigger). Only a scheduled version can be voided, and voiding needs `reason_code` + reason.
- Snapshot `version` is the ETag; `next_change_at` is part of the hash, so a scheduled change reaches phones as a new `rules_version`.
- Bands: a complete ordered partition starting at 0, last band open, or an empty list to withdraw (`backend/rules/band_services.py:21-37`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Phone offline at the change time | keeps the last copy and refreshes when it reconnects; handlers can resolve values at `device_time` (the README does not claim every handler does) | `backend/rules/README.md` "Rules of this app"; `test_field_snapshots.py` |
| A 304 without a stored body | never counts as a snapshot | `capture-catalog-guard.test.ts` "a 304 without a stored body…" |
| Two admins add the same future date | 400 `duplicate_effective_date` | P5 |
| Background refresh fails or the session changes while editing | form and draft kept, retry offered; a late answer of a closed session does not touch the form | `RuleParameterPage.test.tsx` "a failed background refresh keeps the form…", "a late answer of a closed session…" |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/rules/RuleParameterPage.test.tsx` (27), `RuleParametersPage.test.tsx` (10), `VersionHistory.test.tsx` (17), `create-version.test.ts` (20), `version-schema.test.ts` (19), `parameter-labels.test.tsx` (1) | `cd web && npx vitest run src/rules` | 94/94 pass |
| Mobile | `test/rules-snapshot-contacts.test.ts` (2), `capture-catalog-guard.test.ts` (7), `m-06.test.ts` (53) | `cd mobile && node --experimental-strip-types --test test/<file>` | 62/62 pass |
| Backend | `test_rule_api.py` (53), `test_rule_services.py` (43), `test_entomology_bands_411.py` (30), `test_field_snapshots.py` (20), `test_snapshots.py` (15) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | all pass |
| Backend | `test_rule_contract.py` (12) | same | 6 pass, 6 ERROR: `FileNotFoundError /packages/api-client/openapi.yaml`. The container does not mount `packages/`; this is environmental, not a product failure |
| E2E | `web/e2e/rule-parameters.spec.ts` exists; not run here | — | — |

## Gaps found in this flow
- **ADM-01-G1:** the entomology bands screen (`web/src/rules/EntomologyBandsPage.tsx`, `EntomologyBandVersionForm.tsx`) has no Vitest and no e2e spec. Blocks integral test: no (the API is proven). Destination: #431 (checklist: a11y/visual pass of `/settings/entomology-bands`) or backlog.
- **ADM-01-G2:** only the admin holds `entomology_band_version.read`. The entomologist, who owns the protocol, cannot read the band history (B4 403) and sees bands only through W53. Blocks: no. Destination: backlog; owner question below.
- **ADM-01-G3:** bands cannot be voided. A wrong future band is corrected only by a later or same-date empty revision (B6). This works, but W62 does not explain it. Blocks: no. Destination: backlog.
- **Data left on `wbflows`:** `reminder_minutes_before_end` versions "WBF-b3 replay: same value, new version today" (in force, value 60, same as before) and "WBF-b3 replay: scheduled future version" (2027-01-15, voided). ICP band revision 1 (2027-06-01) and revision 2 (empty, same date, withdraws it). The phone rules version changed once because of the new version.

## Questions for the owner
- Should entomologists read (or author) the bands? Today only the admin can.
- Are there any parameters that must not change mid-shift (e.g. speed lock)? Today a "today" version takes effect immediately.
