# Flow DSH-03: operations dashboard (W55)

- **Roles:** supervisor and coordinator (`docs/web-screens.md:91`); route and API need `analytics.operations.read`. Each figure also needs its source permission: tasks `schedule.read`, couriers in field `shift.read`, incidents `incident.read`, fuel `shift.read` + `motorcycle.read` (`backend/analytics/operations_selectors.py:47-57`).
- **Goal:** for a date range and an optional center or quadrant, read the operations figures (tasks planned and done, coverage, couriers in the field, incidents open and closed, fuel litres per km, supply, sync) with numerator, denominator, reasons, partial flag and cutoff, and open the exact source list behind every number.
- **Priority:** P2.
- **Status:** PARCIAL. For the supervisor and admin the 7 available figures and their source lists are COMPLETO-RECORRIDO, and W55 Vitest passes. Supply and sync are still "no source" although sources exist (G1). Source rows of shifts, tasks and fuel do not link to their record (G2). Closed incidents are counted by reception date (G3). The response has no `epi_week` (G4). The default coordinator sees only the two incident figures (G5).

## Diagram

```mermaid
sequenceDiagram
  actor S as Supervisor (W55)
  participant API as /api/v1
  S->>API: GET /dashboards/operations/?date_from&date_to[&center][&quadrant]
  API-->>S: figures{tasks_planned…sync}: value, numerator, denominator, reason, link_filters, source_endpoint
  S->>API: GET /schedule/ | /shifts/ | /incidents/ | /fuel-loads/ ?dashboard=operations&cohort&date_from&date_to&page
  API-->>S: dashboard_sources (or results for fuel): the exact cohort, server paged
  Note over S: only incident codes link to /incidents/$code
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W55 `/dashboards/operations` | pick period, center, quadrant (URL) | `GET /dashboards/operations/` (`figure-query.ts:53`) | 9 figures as KPIs, reasons for nulls | 2 | COMPLETO-RECORRIDO (O1) + Vitest |
| 2 | W55 figure link | open value, numerator or denominator | `/dashboards/operations/sources?endpoint=…` → `GET /schedule/`, `/shifts/`, `/incidents/`, `/fuel-loads/` with `dashboard=operations` (`sources-query.ts:62-100`) | list count = figure | 3 | COMPLETO-RECORRIDO (S1) |
| 3 | sources table | open a row's record | incident code → `/incidents/$code` (`SourceCell.tsx:33-36`) | — | SUP-07 | incidents COMPLETO-AUTO; shifts, tasks, fuel FALTANTE (G2) |
| 4 | W55 supply, sync | read | — | `reason: missing_source_endpoint` | — | FALTANTE (G1) |
| 5 | coordinator opens W55 | read | same | 5 of 7 figures `source_permission_denied` | — | PARCIAL (G5) |

W55 has no chart (only totals; `figures/README.md`), so the "chart plus equivalent table" rule does not apply. W56 (DSH-04) has its chart and table.

## 12-01 audit findings, checked again

| Finding | Now | Evidence |
|---|---|---|
| W55 says supply and sync have no source, but sources exist | still true | O1: `supply`, `sync` → `missing_source_endpoint` (`operations_selectors.py:231-232`) |
| Shift, task and fuel rows do not link to their record | still true | `sources-query.ts:67,78,100` set `code: null`; only incidents link |
| Lead default: closed incidents by closing date | not applied | `operations_selectors.py:132-139` filters `state="closed"` by `server_received_at`; `temporal_basis: "received"` |
| Lead default: `epi_week` in the W55/W56 API | not applied | O1: no `epi_week` key in the response; README says the week is never derived in the browser |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script: `scratchpad/replay/b6/dsh03.py`.

- **O1 (supervisor, 2026-11-30..2026-12-07):** tasks planned 64, done 12, coverage 18.8 % (12/64), couriers in field 6, incidents open 11, closed 7, fuel 0.0405 L/km (51.886 L / 1282 km; exclusions provisional 1, voided 0, unapplied 0), supply and sync `null` + `missing_source_endpoint`. Every figure `partial: true`. Admin gets the same numbers.
- **S1 (supervisor):** each `link_filters` opened its list with the same count: schedule 64 and 12, shifts 6 (`JOR-0277`…), incidents 11 open and 7 closed (`I-000002`, `I-000001`), fuel loads 8 rows; fuel denominator → shifts list with `dashboard_km` per shift.
- **O2 (coordinator):** tasks, coverage, couriers and fuel → `null` + `source_permission_denied`; incidents 11 / 7. Entomologist → 403.
- **V:** range over 366 days → 400 `range_too_long`; `date_from` after `date_to` → 400 `after_date_to`; foreign quadrant → 404; no parameters → 200 (default range).

## Lists, states and validations
- Source lists are server paged, in `dashboard=operations` mode with the figure's exact filters; an unknown endpoint renders plain text and requests nothing (`Figures.test.tsx`).
- A count of zero renders "0"; a null value renders "—" plus the mapped reason (`zero_denominator`, `source_permission_denied`, `quadrant_not_applicable`, `missing_source_endpoint`).
- Fleet figures refuse a quadrant filter (`quadrant_not_applicable`): motorcycles have no quadrant.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Source permission missing | the figure is null with a reason, the link is removed | O2 |
| Area outside scope | 404 | V |
| Session or organization changes | org-scoped query fence drops stale figures | `Figures.test.tsx` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/dashboards/figures/Figures.test.tsx` (8: W55 zero vs unavailable, exact links, source page) | `cd web && npx vitest run src/dashboards src/portal src/settings/SettingsPage.test.tsx` | 8/8 pass (63/63 in the run) |
| Backend | `test_analytics_operations_122.py`, `test_analytics_compare_122.py`, `test_analytics_comparison_legacy_122.py`, `test_analytics_dashboards.py` | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` (12 files) | 127 passed |

## Gaps found in this flow
- **DSH-03-G1:** supply and sync are hard-coded as unavailable (`backend/analytics/operations_selectors.py:231-232`). Candidate sources exist: supply reconciliation (`/reconciliations/`, W16) and phone sync (`/devices/` last sync, W67) **[ASSUMPTION: which facts define each figure]**. The design also lists productivity vs target, closed houses and readings without count (`docs/web-screens.md:91`), which are not built. Blocks integral test: no. Production: no. Destination: new issue (W55 supply/sync and missing design figures), unless the owner drops them.
- **DSH-03-G2:** shift, task and fuel rows in the sources table do not open their record (`web/src/dashboards/figures/sources-query.ts:67,78,100`; `SourceCell.tsx:33`). Records exist: `/operations/shifts/$code`, `/fleet/motorcycles/$code` (motorcycle record, W21, for a fuel load). Breaks the "every number links" rule. Blocks: no. Destination: #431 (checklist).
- **DSH-03-G3:** `incidents_closed` counts incidents whose state is closed and whose **report** was received in the range (`operations_selectors.py:132-139`), not incidents closed in the range. A long-open incident closed this week does not count. Blocks: no. Destination: #431 (checklist: count by closing date, the lead's default).
- **DSH-03-G4:** W55 and W56 responses carry no `epi_week`, so the period shows only as dates (`figures/README.md`). Blocks: no. Destination: #431 (checklist: add `epi_week` as the lead proposed).
- **DSH-03-G5:** the default coordinator lacks `schedule.read`, `shift.read` and `motorcycle.read`, so 5 of 7 figures say "no permission" (O2; `backend/organizations/defaults.py:256-275`). Blocks integral test: yes for the coordinator journey. Destination: #431 (checklist: owner decision on coordinator defaults).
- **Data left on `wbflows`:** none (read-only replay).

## Questions for the owner
- Should W55 show supply and sync? If so: supply = open reconciliation differences or unreceived assignments? Sync = phones not synced for more than N hours?
- Closed incidents in a period: by closing date (proposed) or by report date (today)?
- Should the coordinator see tasks, couriers in the field and fuel in W55?
