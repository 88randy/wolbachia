# Flow DSH-01: entomology dashboard and drill-down (W53)

- **Roles:** entomologist, coordinator and supervisor read W53 `/dashboards/entomology` (`analytics.entomology.read`); the block drill-down also needs `reading.read` + `quadrant.read`; the bag count at the end needs `egg_count.read`; `/dashboards/entomology/counts` needs `egg_count.read`.
- **Goal:** see one epi week of laboratory egg counts (counted, positive, eggs, excluded, missing, eggs per counted) with the previous week, an 8-week trend, a breakdown by quadrant or center and paged blocks, then drill from a block to its points, readings and the current lab count. Each chart has an equivalent table.
- **Priority:** P2.
- **Status:** PARCIAL. The API (week, trend, breakdown, blocks, filters, validations) and the full drill-down are COMPLETO-RECORRIDO, and W53 Vitest passes 26/26. With the default profiles nobody but the admin can walk the whole drill-down: the entomologist cannot open blocks (G2), and the coordinator and supervisor cannot see the count at the end (G2). Blind QA gives each entomologist different totals (G1, same as LAB-02-G1).

## Diagram

```mermaid
sequenceDiagram
  actor U as Entomologist / Coordinator / Supervisor (W53)
  participant API as /api/v1
  U->>API: GET /dashboards/entomology/?week&center&quadrant&weeks&group_by&page&breakdown_page
  API-->>U: totals, previous_totals, trend[], breakdown{}, blocks{} (blind QA applied, disclosures recorded)
  alt holds reading.read + quadrant.read
    U->>API: GET /blocks/?code=<block code>
    U->>API: GET /sampling-points/?block=<id>&ordering=code
    U->>API: GET /readings/?point=<id>&week&status=active
    opt holds egg_count.read
      U->>API: GET /egg-counts/?week&point&include_voided=false
    end
  else holds egg_count.read only (entomologist)
    U->>API: GET /egg-counts/?week&quadrant (W53 counts page)
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W53 | open; default week = current org epi week | `GET /dashboards/entomology/` (`w53-query.ts:29`) | week, partial flag, totals, previous totals, bands | 2 | COMPLETO-RECORRIDO (E1) + Vitest |
| 2 | W53 | change week, center, quadrant, group by, pages | same, with `week`, `center`, `quadrant`, `group_by`, `page`, `breakdown_page`, `weeks` | trend (8 weeks), breakdown, blocks page | 3 or 5 | COMPLETO-RECORRIDO (E2, V1) |
| 3 | W53 trend / heat map / breakdown | read the chart or its table | same response | `ChartDataTable` from the same rows (`use-w53-trend.tsx`, `use-w53-block-table.tsx`, `use-w53-breakdown.tsx`) | — | COMPLETO-AUTO (`W53Page.test.tsx`) |
| 4 | W53 side panel (`?peek=<block>`) | open a block, its points and readings | `GET /blocks/?code`, `/sampling-points/?block`, `/readings/?point&week&status=active` (`drilldown-query.ts:33-70`) | points by code, readings with bag code | 5 | COMPLETO-RECORRIDO as admin and coordinator (D1-D3); entomologist 403 (G2) |
| 5 | drill reading / counts page | read the current count | `GET /egg-counts/?week&point` or `?week&quadrant` (`drilldown-query.ts:81`) | the count that the figure summed | LAB-02 | COMPLETO-RECORRIDO as admin and entomologist (D3, D4); coordinator/supervisor 403 (G2) |

## 12-01 audit finding, checked again

| Finding | Now | Evidence |
|---|---|---|
| Laboratory comparison (W56 `/dashboards/comparison/laboratory`) numbers do not link | still true: `LaboratoryChart.tsx` and `use-comparison-table.tsx` render no link | code read; belongs to DSH-04 (not written here) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts: `scratchpad/replay/b6/dsh01.py`, `dsh01b.py`, `dsh01c.py`, `perms.py`.

- **E1:** default week `2026-W50`, `partial_week: true`. Entomologist: counted 1, eggs 41 (the LAB-02 count). `bands: []` (no band version configured).
- **E2 (2026-W49, weeks=8, group_by=quadrant):** entomologist counted 14 / positive 7 / eggs 1729 / missing 74 / 123.5 eggs per counted; previous week counted 18, 29.4. Trend W42..W49 has 8 rows. Breakdown 8 quadrants, blocks 15. `group_by=center` → 2 breakdown rows.
- **E3 (same week, other readers):** coordinator and supervisor counted 16 / eggs 1753; entomologist-2 counted 3 / eggs 1524; admin counted 2 / eggs 1503. Trend W42: 105 readings for the entomologist, 87 for entomologist-2. `missing_count` is 74 for all. Regulatory and government → 403.
- **D1-D3 (admin, block Q-MER-02-B1, W49):** `/blocks/?code` returns the same id as the dashboard. 8 points P1..P8. Six readings with bag codes. One current count (3). Drill sum: 1 counted, 3 eggs = the block figure (1, 3).
- **D4:** entomologist `/egg-counts/?week=2026-W49&quadrant=Q-MER-02` → 3 current counts, sum 37 = breakdown row (3, 37).
- **G2 probes:** entomologist `/blocks/` 403, `/sampling-points/` 403, `/readings/` 200. Coordinator `/blocks/` 200, `/readings/` 200, `/egg-counts/` 403.
- **V1 validations:** `week=2026-W99` and `week=abc` → 400 `invalid`; unknown center or quadrant → 404; `page_size=500` → 400 `max_value`; `weeks=27` → 400 `max_value`, `weeks=0` → 400 `min_value`; `group_by=foo` → 400 `invalid_choice`; `page=999` → 404; anonymous → 401.

## Lists, states and validations
- Blocks and breakdown are paged on the server (`page`, `breakdown_page`, `page_size` ≤ 200), ordered by block code. Filters live in the URL.
- Missing weeks in the trend come as `readings: 0` and a null average: a gap, not a zero. A zero denominator returns `value: null, reason: "zero_denominator"`, shown as "—" plus the reason.
- No band version → `bands: []` and a "no thresholds" note with a link to W62 (`W53WeekNotes.tsx:15-21`).
- Missing permission for the drill → a note (`W53WeekNotes.tsx:20`) and the block code is plain text (`W53FigureLink.tsx:18`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Week or area outside scope | 400 / 404, nothing leaks | V1 |
| Session or organization changes | stale responses are dropped by the org-scoped query fence | `W53Page.test.tsx` |
| Permission removed | route guard (`routes.tsx:41`), API 403 | E3 (regulatory, government) |
| A count is voided meanwhile | next read drops it (live aggregate) | LAB-02 C9 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/dashboards/W53Page.test.tsx` (16), `W53Drill.test.tsx` (3), `w53-state.test.ts` (7), `drilldown-query.test.ts` (1), `heat-levels.test.ts` (1) | `cd web && npx vitest run src/dashboards src/portal src/settings/SettingsPage.test.tsx` | 12 files, 63/63 pass (W53 part: 28) |
| Backend | `test_analytics_entomology_38.py`, `test_analytics_entomology_414.py`, `test_analytics_dashboards.py` | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` (12 files) | 127 passed |
| E2E | `web/e2e/w-53.spec.ts` exists; not run here | — | — |

## Gaps found in this flow
- **DSH-01-G1:** blind QA gives each reader different W53 totals with no "hidden" counter (E3: 14 vs 16 vs 3 vs 2 counted). Same root cause as [LAB-02-G1](lab-02-egg-count.md) (`backend/analytics/entomology_selectors.py:109-115`). Blocks integral test: yes. Production: yes unless intended. Destination: #431 (checklist, with LAB-02-G1).
- **DSH-01-G2:** no default profile except admin can walk the drill-down. The block link needs `reading.read` + `quadrant.read` (`web/src/dashboards/W53FigureLink.tsx:18`). The entomologist's `quadrant.read` was withdrawn on purpose (`backend/organizations/defaults.py:300-303`). Coordinator and supervisor lack `egg_count.read`, so the count cell stays hidden (`web/src/dashboards/DrillBagLink.tsx:16`). Blocks integral test: yes for "drill from block to count". Production: no (the entomologist has the counts page by quadrant). Destination: #431 (checklist: owner decision on drill permissions; a lookup-level point list for the entomologist).
- **DSH-01-G3:** the laboratory comparison (W56 laboratory) numbers do not link to their counts (12-01 finding still open). Blocks: no. Destination: backlog (DSH-04).
- **Data left on `wbflows`:** none (read-only replay). Each W53 read records numeric disclosure receipts for the reader, as designed.

## Questions for the owner
- Who must reach the bag count from W53: the entomologist (needs point read access again), the coordinator and supervisor (need `egg_count.read`), or only the admin?
- Should W53 say how many counts are hidden by blind QA (see LAB-02)?
