# Flow LAB-10: larval studies EA-1 (W42, optional module)

- **Roles:**
  - capture and read: entomologist (`larval_survey.create`, `larval_survey.read`);
  - void and switch the module on or off: admin only (`larval_survey.void`, `larval_module.enable`; `backend/lab/larval/permissions.py:7-8`);
  - supervisor, coordinator, regulatory and warehouse: 403.
- **Goal:** when the organization turns the module on, the entomologist captures an EA-1 house survey per quadrant and date (houses inspected/positive, containers with water/positive, pupae, houses with pupae) and sees the computed indices (ICP, IRP, Breteau, pupae indices) with the official ICP bands. Ovitrap egg data is never an input. A survey is corrected by voiding it.
- **Priority:** P3.
- **Status:** FALTANTE. W42 has no web route or code (`docs/flows/inventory.md:444,582-584`), and the module switch has no screen. The backend is COMPLETO-RECORRIDO (gate, capture, computed values, every validation, filters, void, scope) and COMPLETO-AUTO (`test_lab_larval_119.py` 30/30). Already scoped in #457.

## Diagram

```mermaid
sequenceDiagram
  actor Ad as Admin
  actor E as Entomologist (W42, not built)
  participant API as API
  E->>API: GET /larval-module/  (enabled false by default)
  E->>API: POST /larval-surveys/
  API-->>E: 409 module_disabled (unblocked_by_role admin)
  Ad->>API: POST /larval-module/ {enabled true, adopted_metrics?}
  E->>API: GET /larval-protocols/ (op08-historical-v1, metrics, adoption)
  E->>API: POST /larval-surveys/ {quadrant, surveyed_on, species, counts...}
  API-->>E: 201 LS-00001 + calculations[{metric, value|null, reason, band}]
  E->>API: GET /larval-surveys/?quadrant&species&date_from&date_to&ordering&include_voided&code
  Ad->>API: POST /larval-surveys/{id}/void/ {reason}
  API-->>Ad: 204 / 409 already_voided
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | (none; design: settings) | turn the module on, choose adopted metrics | `POST /larval-module/` (`backend/lab/larval/views.py:139-167`) | appended setting; latest wins | 2 | FALTANTE in web; API COMPLETO-RECORRIDO (G1, G2) |
| 2 | W42 capture (not built) | enter the six counts for a quadrant and date | `POST /larval-surveys/` (`views.py:110-124`) | `LS-nnnnn`, calculations on read | 3 | FALTANTE in web; API COMPLETO-RECORRIDO (S1–S3, V1–V9) |
| 3 | W42 indices panel (not built) | read the indices and bands | `calculations[]` in the survey, `GET /larval-protocols/` | values or `null` + reason; band status | — | FALTANTE in web; API COMPLETO-RECORRIDO (S1, S2, E1) |
| 4 | W42 list (not built) | filter quadrant, species, dates; code lookup; sort; include voided | `GET /larval-surveys/` | server filters before paging | 5 | FALTANTE in web; API COMPLETO-RECORRIDO (L) |
| 5 | W42 void (not built) | void with reason | `POST /larval-surveys/{id}/void/` | appended void, hidden by default | — | FALTANTE in web; API COMPLETO-RECORRIDO for admin (D2–D4); entomologist 403 (G3) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a8/lab10.py` (outside git). Web sessions `demo-entomologist`, `demo-entomologist-2`, `demo-admin` and the access users. The design's sample values were used (`design/web/screens/W42-larval-studies.png`).

- **E0–E1:** module state `{enabled: false, adopted_metrics: [ipp, icpp], since: null}`. Protocol `op08-historical-v1`, species `aedes_aegypti`, `aedes_albopictus`; metrics ipp, icpp (adopted), icp, irp, breteau (not adopted, banded).
- **S0:** create while disabled → 409 `module_disabled`, `blocked_by: [{reason: module_disabled, unblocked_by_role: admin}]`.
- **G1–G2:** the entomologist cannot switch the module on (403); the admin can → 201 enabled.
- **S1:** Q-MER-01, 2026-12-07, houses 100/4, containers 320/9, pupae 26, houses with pupae 3 → 201 `LS-00001`. Calculations: ipp 26.0 pupae per 100 houses, icpp 3.0 %, both band `unconfigured`; icp (4/100), irp (9/320), breteau (9/100) → `value: null`, reason `protocol_not_verified`, band `not_applicable`. The design shows ICP 4.0 %, IRP 2.8 % and Breteau 9 as the main figures (G4).
- **S2:** all counts 0 → 201 `LS-00002`, every value `null` with reason `zero_denominator` (never 0).
- **V1–V9:** positive houses > inspected → 400 `exceeds_inspected`; positive containers > inspected → 400 `exceeds_inspected`; houses with pupae > pupae → 400 `below_houses_positive_pupae`; date 2030-01-01 → 400 `future_date`; species `culex` → 400 `species_protocol_mismatch`; protocol `annex5-2024` → 400 `unknown_protocol`; extra `egg_count` → 400 `source_mixing_not_allowed`; negative pupae → 400 `min_value`; unknown quadrant → 404.
- **L:** list 2; `quadrant`, `species`, `date_from`/`date_to` filters 2; `ordering=code` ascending; `ordering=bogus` → 400 `invalid_choice`; `code=LS-00001` → 1.
- **D1–D4:** entomologist void → 403. Admin void with "x" → 400 `void_reason_too_short` (min 10); with a reason → 204; again → 409 `already_voided`. With `include_voided=true` the voided `LS-00003` shows `is_voided: true` and its reason.
- **P:** supervisor, coordinator, regulatory, warehouse → 403 on list and create; `demo-entomologist-2` lists and creates (201 `LS-00004`).
- **G3–G5:** admin switches the module off → 201; the list still answers (3 active surveys); create → 409 `module_disabled`. The module was left off, as found.

## Lists, states and validations
- **List (API):** paging (standard), filters center, quadrant, species, protocol, `date_from`, `date_to`, `include_voided`; ordering `±surveyed_on` (default newest), `±code`; code lookup; `Cache-Control: private, no-store` (`views.py:63-104`, `serializers.py:37-47`). Scope by center/quadrant before paging.
- **Rules:** counts 0..1,000,000; positive ≤ inspected; houses with pupae ≤ houses inspected and ≤ total pupae; no future date in the organization's time zone; protocol and species from the code-owned protocol; egg/ovitrap fields refused (`services.py:26-27,76-118`).
- **States:** active → voided (terminal, appended). Module off: reads stay, create and void answer 409 (decision 207).
- **Computed values:** derived on read, never stored; one half-up rounding; unadopted or unverified metrics are `null` with a reason; a band classifies only when a band set (#411) is in force for the survey day, otherwise `unconfigured`; a `null` value is `not_applicable` (`selectors.py:37-77`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Admin turns the module off while someone captures | next create/void → 409 `module_disabled`; history readable | G3–G5; `test_lab_larval_119.py::test_enabled_capture_then_disable_keeps_history_readable`, `::test_void_while_disabled_returns_409` |
| Two people void at once | second → 409 `already_voided` (row lock) | D4 |
| Quadrant outside the user's scope or another organization | 404, same as unknown | V9; `::test_foreign_organization_center_and_quadrant_isolation` |
| Band set withdrawn | values become neutral again | `::test_a_withdrawn_band_set_is_neutral_again` |
| Session expired | no web screen | NO VERIFICADO |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Backend | `test_lab_larval_119.py` (30: worked example, half-up rounding, zero denominators, module gate, adoption, impossible counts, DB guards, bands in force, default deny, isolation, filters, void, insert-only, constant query count) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | 30/30 pass (part of a 124/124 run of 6 files) |
| Web | none (no W42 code) | — | — |

## Gaps found in this flow
- **LAB-10-G1:** W42 has no web route, screen or client call; the larval endpoints have zero callers (`docs/flows/inventory.md:444,582-584`). Blocks integral test: no (optional module, off by default). Production: yes only if the client runs EA-1 surveys. Destination: #457 (already in scope: "web W42 screens … capture, list, void").
- **LAB-10-G2:** the module switch and metric adoption have no screen; only the API (`POST /larval-module/`) can turn it on. Blocks: no / same as G1. Destination: #457 (already in scope: "module enable/adopt-metrics setting").
- **LAB-10-G3:** the entomologist who captures a survey cannot void it; only the admin holds `larval_survey.void` (`backend/lab/larval/permissions.py:7-8`). A wrong capture needs the admin. Blocks: no / no. Destination: #457 (checklist: owner decides who voids).
- **LAB-10-G4:** ICP, IRP and Breteau are never shown as numbers (`protocol_not_verified`) until the organization adopts them, and with the defaults the ICP bands in the design never classify; the demo has no band set, so even ipp/icpp are `unconfigured`. This is the documented assumption (OP08 historical, `backend/lab/larval/README.md:9-10`), but the design's main figures are those three. Blocks: no / no until the owner confirms the formula source. Destination: #457 (its Notes already say the formulas need a verified source).
- **LAB-10-G5:** the design has an "EA-2 · Verification" tab; the backend models EA-1 only. Blocks: no / no. Destination: owner question, then #457 if wanted.
- **LAB-10-G6:** larval surveys do not feed any dashboard. Destination: #457 (already in scope).

## Questions for the owner
1. Will the program run EA-1 larval surveys at all? If not, W42 can stay out of the first release.
2. Who may void a survey: the entomologist who captured it, or only the admin?
3. Which source rules ICP, IRP and Breteau (OP08 historical manual or the CENAPRECE 2024 guide), and which ICP bands apply?
4. Is EA-2 (verification) needed?

## Data left on `wbflows`
- Larval module: two appended settings (on, then off). Current state is off, as found.
- Surveys on Q-MER-01: `LS-00001` (design values, 2026-12-07), `LS-00002` (all zero), `LS-00004` (by `demo-entomologist-2`, design values) active; `LS-00003` (2026-12-06) voided with reason "WBF A8 replay: test survey voided".
