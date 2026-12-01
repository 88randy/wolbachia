# Dashboards

W54/W55 and the legacy analytics chart components retain their existing contracts.
W53 uses `/api/v1/dashboards/entomology/` for the missing weekly block projection.
All reads use the generated client and organization/session query ownership.

## W53 (#38)

`/dashboards/entomology?week=YYYY-Www&center=&quadrant=&page=` selects the
organization's epi week. The server owns aggregation and block paging. Cards
show current laboratory observations and the existing eggs-per-counted-paddle
average; they do not claim a new biological risk formula or final QA approval.
Zero denominators remain unavailable with a reason. Future/current unfinished
weeks are marked partial. Historical cohorts follow the source's retained epi
week, so changing the organization's convention or time zone cannot disconnect
a figure from its reading or bag.

The chart and its keyboard table share the same paged block rows. Totals link to
that block breakdown; using the raw lab count list would lose reading-exclusion
semantics. A block figure opens
`/dashboards/entomology/blocks/<human-code>?week=&block=`. The block code resolves
through the existing scoped list; the URL's internal block ID grants no access.
Point codes and reading selection stay in the query string. Existing point and
reading endpoints perform paging and filtering. A bag link preserves the selected
point and week in `/dashboards/entomology/readings?code=<bag-code>&point=&week=`;
this final laboratory list uses the existing independently authorized count API.
Browser Back restores each earlier stage.

Links require the destination permissions from `/me/`: block exploration uses
`quadrant.read` and `reading.read`; bag numbers use `egg_count.read`. Numeric lab
visibility and disclosure stay backend-owned. No field egg count is displayed.

No entomology band configuration or reviewed protocol exists in the current
contract. W53 therefore displays "No thresholds configured", with W62 available
only under its actual `rule_parameter.read` permission. No sample thresholds,
larval formulas, pupae/IPP/ICPP or map-risk categories are inferred.

## Verification

- `W53Page.test.tsx`: weekly filter/history, linked figures, keyboard table,
  missing thresholds/permissions, empty/partial week and zero denominator.
- `drilldown-query.test.ts`: server point/week/bag filters and no implicit shell
  center substitution.
- `e2e/w-53.spec.ts`: R8 reaches B-4471 in four activations, and W53's es-MX/en,
  light/dark, 1280/1440 keyboard/axe/overflow matrix.
- `backend/tests/test_analytics_entomology_38.py`: lab provenance, exclusions,
  organization scope, QA disclosure, paged totals, bounded queries and epi weeks.

Design adjustments: real lab counts replace sample field counts; observational
metrics replace unconfirmed sample indices; the paged block chart/table replaces
the sample map because no risk-band protocol is configured. No new dependency.
