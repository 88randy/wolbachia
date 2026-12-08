# Flow DSH-02: Wolbachia prevalence (W54)

- **Roles:** entomologist and coordinator per `docs/web-screens.md:90`. The route and the API need `analytics.wolbachia.read` **and** `sample.read` (`web/src/dashboards/routes.tsx:78-79`, `backend/analytics/README.md`). Admin holds both.
- **Goal:** read the percentage of valid samples that are Wolbachia-positive for a period (by day or epi week), with numerator, denominator, n, Wilson 95 % interval, exclusions, partial flag and the 80 % informational target, then open the exact sample cohort behind each number.
- **Priority:** P2.
- **Status:** PARCIAL. For the entomologist and admin the whole flow is COMPLETO-RECORRIDO (figure, weekly and daily series, cohort drill-down, validations) and W54 Vitest passes 20/20. The coordinator gets 403 because the default coordinator profile has no `sample.read` (G1). The design's line per quadrant is not built (G2).

## Diagram

```mermaid
sequenceDiagram
  actor E as Entomologist (W54)
  participant API as /api/v1
  E->>API: GET /dashboards/prevalence/?date_from&date_to&granularity=week|day[&center][&quadrant]
  API-->>E: metric {value, numerator, denominator, n, exclusions, confidence_interval, internal_target, link_filters}, series[{period, epi_week, metric}]
  E->>API: GET /wolbachia-samples/?dashboard=prevalence&cohort_status=valid|positive|invalid…&date_from&date_to&page
  API-->>E: the exact samples behind the figure (server paged)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W54 `/dashboards/prevalence` | open; pick period, granularity, center, quadrant (URL) | `GET /dashboards/prevalence/` (`prevalence-query.ts:32`) | total figure + series | 2 | COMPLETO-RECORRIDO (P1, P2) + Vitest |
| 2 | W54 chart and table | read the line or the keyboard table | same rows (`use-w54-table.tsx`, kit `ChartDataTable`, open by default) | missing periods break the line; null = "—" + reason | 3 | COMPLETO-AUTO (`W54Page.test.tsx`) |
| 3 | W54 figure link | open the cohort (value, numerator or an exclusion) | `GET /wolbachia-samples/?dashboard=prevalence&cohort_status=…` (`prevalence-samples-query.ts:113`) at `/dashboards/prevalence/samples` | same count as the figure | sample detail (W40) | COMPLETO-RECORRIDO (S1, S2) + Vitest |
| 4 | coordinator opens W54 | — | `GET /dashboards/prevalence/` | 403 | — | ROTO for the default coordinator (G1) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script: `scratchpad/replay/b6/dsh02.py`.

- **P1 (entomologist, 2026-10-01..2026-12-07, week):** 47.6 % = 192/403, n 403, Wilson 42.8–52.5, exclusions `invalid 7, missing_result 26, unreceived 0, disputed 0, voided 0, unapplied 0`, `partial: true`, internal target 80 % informational. Series W40..W50, each with `epi_week`; W40 `value: null` with 0/0 (a gap, not a zero). Admin gets the same figure.
- **P2 (day, 2026-12-01..07):** 7 daily items without `epi_week`; 12-04..12-06 `value: null, reason: zero_denominator`.
- **S1/S2:** `link_filters` (`cohort_status=valid`) → list count 403; `numerator_link_filters` (`cohort_status=positive`) → list count 192. Both equal the figure.
- **V:** range over 366 days → 400 `range_too_long`; `date_from` after `date_to` → 400 `after_date_to`; `granularity=month` → 400 `invalid_choice`; foreign quadrant → 404; samples list without dates → 400 `required`; no parameters → 200 (default range).
- **G1:** coordinator → 403 `permission_denied`; supervisor → 403 (no `analytics.wolbachia.read`, expected).
- FLD-11 shows a single new sample entering this figure ([fld-11-sample-collect.md](fld-11-sample-collect.md), P1).

## Lists, states and validations
- The samples list is paged, ordered and filtered on the server; the period filters are locked (editable, never removable). Without a period nothing is queried and a "choose a period" state shows.
- Cohort whitelist: `valid` (default), `positive`, exclusion facets and `voided`; never combined with `include_voided` or `pending_result` (`prevalence-samples-query.test.ts`).
- Measured negative = real 0 %; empty period = null with a reason. Unconfigured bands stay neutral.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Scope or session change | old figure dropped before a held response resolves | `W54Page.test.tsx` |
| Area outside the reader's grant | 404, same as unknown | V |
| Missing one of the two permissions | route guard + API 403 | G1; `W54Page.test.tsx` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/dashboards/prevalence/W54Page.test.tsx` (13), `W54SamplesPage.test.tsx` (5), `prevalence-samples-query.test.ts` (2) | `cd web && npx vitest run src/dashboards src/portal src/settings/SettingsPage.test.tsx` | 20/20 pass (63/63 in the run) |
| Backend | `test_analytics_prevalence_122.py`, `test_prevalence_samples_122.py` | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` (12 files) | 127 passed |
| E2E | W54 cases in `web/e2e/w-53.spec.ts`, `w-54.spec.ts`; not run here | — | — |

## Gaps found in this flow
- **DSH-02-G1:** the default coordinator profile has `analytics.wolbachia.read` but not `sample.read` (`backend/organizations/defaults.py:256-275`), so W54 is refused (route `web/src/dashboards/routes.tsx:78-79`, API 403). The dashboard home hides the entry. Blocks integral test: yes for the coordinator journey. Production: yes if coordinators must see prevalence. Destination: #431 (checklist: owner decision; add `sample.read` to the coordinator default or relax the pairing).
- **DSH-02-G2:** the design asks for a line per quadrant with the release band and a dotted threshold (`docs/web-screens.md:90`). W54 draws one line for the filtered area; the multi-quadrant overlay was left to #122, which is closed (`web/src/dashboards/prevalence/README.md`). Blocks: no. Destination: backlog.
- **DSH-02-G3:** voided samples in the cohort list show no void reason or author (the API does not expose them; `prevalence/README.md`). Blocks: no. Destination: backlog.
- **Data left on `wbflows`:** none (read-only replay).

## Questions for the owner
- Should the coordinator see W54 and the sample list (needs `sample.read`), or only the figure?
- Is one line per quadrant on the same chart still wanted, or is the area filter enough?
