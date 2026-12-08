# Flow DSH-04: comparison across centers or quadrants (W56)

- **Roles:** coordinator (main user per `docs/web-screens.md`), supervisor, admin. Web W56 `/dashboards/comparison` (operations metrics and prevalence, `GET /dashboards/compare/`) and `/dashboards/comparison/laboratory` (positive index, eggs per ovitrap, legacy `GET /analytics/comparison/`).
- **Goal:** pick one indicator and compare it across centers or quadrants for a period, against the previous period of the same length: bar chart plus an equivalent table; every figure links to the list behind it; a missing value shows "—" with a reason.
- **Priority:** P3.
- **Status:** PARCIAL. The API and the W56 screens work: calls replayed (D1–D7) and `Figures.test.tsx` / `ComparisonPage.test.tsx` pass. But for the coordinator, the role the screen is designed for, 6 of the 9 operations metrics answer only "—" `source_permission_denied`, and prevalence is offered but answers 403 (G1, G2).

## Diagram

```mermaid
sequenceDiagram
  actor C as Coordinator / Supervisor (W56)
  participant F as GET /dashboards/compare/
  participant L as GET /analytics/comparison/
  C->>F: metric, group_by=center|quadrant, date_from, date_to, center, quadrant, page
  F->>F: metric permission (operations or wolbachia) + source permissions per metric
  F-->>C: rows[figure{value, reason, numerator, denominator, link_filters}, previous_value, delta], filters, previous_filters
  C->>L: laboratory tab: indicator=positive_index|eggs_per_ovitrap, group_by, center, dates
  L-->>C: rows[value, numerator, denominator, previous_value], unit
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W56 | choose metric (only those the profile may read), grouping, period, center/quadrant | `GET /dashboards/compare/?metric&group_by&date_from&date_to&center&quadrant&page&page_size` (`web/src/dashboards/figures/figure-query.ts:57-82`) | bars + table, previous period, delta | 2 | COMPLETO-RECORRIDO for supervisor/admin (D1–D5, F1); PARCIAL for coordinator (G1, G2) |
| 2 | W56 | click a figure | link to `/dashboards/operations/sources?...` with the row's `link_filters` | source list | — | COMPLETO-AUTO (`Figures.test.tsx`, DSH-03) |
| 3 | W56 laboratory | positive index / eggs per ovitrap by center or quadrant | `GET /analytics/comparison/?indicator&group_by&center&date_from&date_to` (`web/src/dashboards/comparison/comparison-query.ts:97-117`) | chart + table, no links | — | COMPLETO-RECORRIDO (D7) + `ComparisonPage.test.tsx` |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a7/reg_adm.py` and `followup.py` (read only), web sessions.

- **D1:** `demo-coordinator` `metric=coverage&group_by=center` → 200, `Cache-Control: private, no-store`, keys `count, cutoff, filters, group_by, metric, next, previous, previous_filters, results`; default period 2026-11-10..12-07, previous 2026-10-13..11-09. Every row: `value null`, `reason source_permission_denied`.
- **D2:** `group_by=quadrant&page_size=10` → 9 quadrants, one page.
- **F1 (per metric, by profile):**
  - supervisor and admin: real values, e.g. coverage Centro-Oriente 22.5, Poniente-Norte 9.1; tasks planned 40/22; couriers in field 5/1; fuel 0.024/0.0221 l/km; incidents open 8/3.
  - coordinator: `tasks_planned`, `tasks_done`, `coverage`, `couriers_in_field`, `fuel_litres_per_km` → all `source_permission_denied`; only `incidents_open` / `incidents_closed` have values.
  - everyone: `supply` and `sync` → `missing_source_endpoint` (no source yet, documented in `web/src/dashboards/figures/README.md`).
- **D3:** `metric=prevalence` → coordinator 403, supervisor 403, admin 200 (55.7 / 67.2). The coordinator holds `analytics.wolbachia.read` (so W56 offers prevalence) but not `sample.read`, which `comparison_groups` requires (`backend/analytics/compare_selectors.py:59-60`).
- **D4:** `metric=bogus` → 400 `invalid_choice`; reversed dates → 400 `date_from after_date_to`.
- **D5:** `center=<C-DEMO-01>&group_by=quadrant` → 6 quadrants of that center only; unknown center → 404 `not_found`.
- **D6:** `demo-regulatory` → 403.
- **D7:** laboratory `indicator=positive_index&group_by=quadrant` (coordinator) → 200, 8 rows with numerator, denominator, value, previous value (e.g. Q-MER-03 82.1 %, previous 85.0 %); supervisor `eggs_per_ovitrap` by center → 2 rows; regulatory → 403.
- The inactive replay center `WBF-A78EAE77` (ADM-04) appears as a row with 0 or `zero_denominator` (G3).

## Lists, states and validations
- Server paging (`page`, `page_size` ≤ max), one metric per request; ordering by center/quadrant code; filters echoed back in `filters` / `previous_filters`; the period, grouping and metric live in the URL (`w56-search.ts`).
- A null figure always carries a reason code; a measured zero shows "0" without reason. The chart has an equivalent table, open by default.
- Center and quadrant filters must be inside the actor's scope (404 otherwise).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Metric not allowed | metric not offered; a hand-written URL falls back to the first allowed one | `Figures.test.tsx` "W56 only offers the metrics the profile may read"; `w56-search.ts` |
| Metric offered but sources denied | "—" + reason `source_permission_denied` | F1 |
| Prevalence offered but `sample.read` missing | 403, the page shows its error state | D3 (G2) |
| Session expired / organization switch | shared session query fence | `figure-query.ts` (`orgScopedQueryOptions`) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/dashboards/figures/Figures.test.tsx` (7, 2 for W56), `src/dashboards/comparison/ComparisonPage.test.tsx` (1) | `cd web && npx vitest run src/dashboards/figures src/dashboards/comparison …` | pass (part of an 11-file, 89/89 run) |
| Backend | `test_analytics_compare_122.py` (12), `test_analytics_comparison_legacy_122.py` (4), `test_comparison_retention_w56_w61.py` (9) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | pass (part of a 171/171 run) |

## Gaps found in this flow
- **DSH-04-G1:** the coordinator default profile lacks the source permissions behind 5 operations metrics (`schedule.read`, `shift.read`, `motorcycle.read`; `backend/analytics/operations_selectors.py:47-57`), so W56 shows "—" for coverage, tasks, couriers in field and fuel (F1). The metric gate is `analytics.operations.read` only (`backend/analytics/compare_selectors.py:33-34`), the source gate is per metric. Blocks integral test: yes if the script compares centers as coordinator. Production: yes for the coordinator. Destination: owner question (grant read-only `schedule.read`/`shift.read`/`motorcycle.read` to coordinator, or let the aggregate skip source permissions), then #431.
- **DSH-04-G2:** W56 offers prevalence to anyone with `analytics.wolbachia.read` (`web/src/dashboards/figures/use-w56-page.ts:20`), but the API also requires `sample.read` (`backend/analytics/compare_selectors.py:59-60`); the coordinator gets 403 (D3). Blocks: no. Destination: backlog (align the web gate with the API, or the coordinator profile with G1).
- **DSH-04-G3:** inactive centers stay in the comparison (`Center.objects.filter(organization=…)` without `is_active`, `backend/analytics/compare_selectors.py:65`). Blocks: no. Destination: backlog.
- **DSH-04-G4:** `supply` and `sync` are always `missing_source_endpoint`. Known and documented (`web/src/dashboards/figures/README.md`). Blocks: no. Destination: backlog.
- **DSH-04-G5:** laboratory indicators use the legacy `/analytics/comparison/` and their figures have no links to a source list (documented in `docs/web-screens.md` W56). Blocks: no. Destination: #457 (reporting follow-ups) or backlog.
- **Data left on `wbflows`:** none (read only).

## Questions for the owner
- Should the coordinator see schedule, shift and fuel figures in W56 (and so hold read access to those lists), or only aggregates without drill-down?
- Should closed centers appear in comparisons for periods when they were active?
