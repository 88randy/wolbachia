# Dashboards

W54 uses the complete prevalence slice from #420; see
[prevalence](prevalence/README.md) for `/dashboards/prevalence`, `/dashboards/prevalence/samples` and tests.
Every screen here uses the kit dashboard template (#453, `docs/ui-kit/README.md` §3):
`DashboardPage` + one filter toolbar row + `FigureRow` + `ChartSection` with its `ChartDataTable`.
W55 (`/dashboards/operations`) and W56 (`/dashboards/comparison`) consume the uniform figure
contract of `/api/v1/dashboards/operations/` and `/dashboards/compare/`; see
[figures](figures/README.md). Closes #169.
W53 uses `/api/v1/dashboards/entomology/` for the missing weekly block projection.
All reads use the generated client and organization/session query ownership.

## W53 (#38)

`/dashboards/entomology?week=YYYY-Www&center=&quadrant=&page=` selects the
organization's epi week. The server owns aggregation and block paging. Cards
show current laboratory observations and the existing eggs-per-counted-paddle
average; they do not claim a new biological risk formula or final QA approval.
Each KPI shows its absolute signed change from the preceding epi week under the
same area and visibility rules. Missing prior data or an unavailable average
shows `—`; measured zero remains comparable. The week stepper shows the selected
organization-calendar range and the partial notice names its closing date.
Zero denominators remain unavailable with a reason. Future/current unfinished
weeks are marked partial. Historical cohorts follow the source's retained epi
week, so changing the organization's convention or time zone cannot disconnect
a figure from its reading or bag.

The Recharts bar chart (eggs per counted paddle) and its keyboard table share the same
paged block rows; the drill-down links live in the table (`?view=table` opens it). Totals link to
that block breakdown; using the raw lab count list would lose reading-exclusion
semantics. A block figure opens
`/dashboards/entomology/blocks/<human-code>?week=`. The block code resolves
through the existing scoped list; no redundant block UUID is carried in the URL.
Point codes and reading selection stay in the query string. Existing point and
reading endpoints perform paging and filtering. A bag link preserves the selected
point and week in `/dashboards/entomology/counts?code=<bag-code>&point=&week=`;
this final laboratory list uses the existing independently authorized count API.
The dashboard's center, quadrant, page and view remain in each drill URL and the
Back link restores them. Drill table paging uses `drill_page` independently.
Breadcrumbs use human block/point/bag codes; readings use their recorded time.
Count history marks the current result with a pill and puts it first within the
returned page. The existing lab endpoint orders by creation time and does not
support global current-result ordering across history pages.

Excluded and missing-count figures remain plain text: reading/count lists do not
support these exact cohort filters. Bag `lab_status` describes a different cohort
and cannot represent eligible readings without a count or index-excluded readings.

Links require the destination permissions from `/me/`: block exploration uses
`quadrant.read` and `reading.read`; bag numbers use `egg_count.read`. Numeric lab
visibility and disclosure stay backend-owned. No field egg count is displayed.

No entomology band configuration or reviewed protocol exists in the current
contract. W53 therefore displays "No thresholds configured", with W62 available
only under its actual `rule_parameter.read` permission. No sample thresholds,
larval formulas, pupae/IPP/ICPP or map-risk categories are inferred.
Biological indices are not delivered: ICP/IRP/Breteau require larval-survey sources
absent from these ovitrap readings; the lab IPO formula is still pending.

## Verification

- `W53Page.test.tsx`: weekly filter/history, linked figures, keyboard table, chart = table,
  missing thresholds/permissions, empty/partial week and zero denominator.
- `drilldown-query.test.ts`: server point/week/bag filters and no implicit shell
  center substitution.
- `W53Drill.test.tsx`: original/recount current status, null bag code, reading
  title, ancestor links and restoration of origin filters.
- `e2e/w-53.spec.ts`: R8 reaches B-4471 in four activations, and W53's es-MX/en,
  light/dark, 1280/1440 keyboard/axe/overflow matrix.
- `backend/tests/test_analytics_entomology_38.py`: lab provenance, exclusions,
  organization scope, QA disclosure, paged totals, bounded queries and epi weeks.

Design adjustments: real lab counts replace sample field counts; observational
metrics replace unconfirmed sample indices; the paged block chart/table replaces
the sample map because no risk-band protocol is configured. No new dependency.
The multi-week trend, heat map, side-panel drill-down, center/quadrant breakdown
and lab IPO remain follow-ups owned by the orchestrator.
