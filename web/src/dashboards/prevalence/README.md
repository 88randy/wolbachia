# W54 prevalence and sample cohorts (#169)

`/dashboards/prevalence` consumes the generated `PrevalenceDashboard` from
`/api/v1/dashboards/prevalence/`. The previous `/dashboards/wolbachia-prevalence`
address remains compatible. Both it and `/dashboards/prevalence/samples` (#453; the old
`/samples` address redirects there with its query string, `replace`) require
`analytics.wolbachia.read` and `sample.read`; the dashboard home hides the entry
without either permission. The backend rechecks actual paired area grants.

`period`, `granularity`, `center` and `quadrant` live in the URL. Inclusive date
ranges end on today in the organization's timezone. The response owns the epi
week label, numerator, denominator, n, Wilson interval, exclusions, partial state,
cutoff and informational internal target. The browser only formats them.
Null value/bounds render `—` with a reason; a measured negative remains zero.
Unconfigured biological bands stay neutral. Missing periods interrupt the line.
The chart and its keyboard table (kit `ChartDataTable`, open by default) use the same server rows.

The API `epi_week` label (`YYYY-Www`) is split and formatted with `analytics.epiWeek`
(chart axis) and `analytics.epiWeekLong` (table); the week is never derived from dates.
The 80 % target and unavailable (`—`) values are plain text, not links. A `reason` is
mapped by its code (`zero_denominator`); an unknown code gets a generic explanation.

Every figure uses its `link_filters` (or `numerator_link_filters`). Exclusion
links use the documented exclusion facet on those exact filters. The samples list
reuses W40 columns/detail and the shared DataTable. Paging, ordering, date/area
and cohort remain server-owned. The samples list requires `date_from` and `date_to` (the API caps the range at 366 days): the
period filters and the hidden `dashboard` marker are `locked` table filters (editable,
never removable or cleared; no chip for `dashboard`). Without a period nothing is queried
and a "choose a period" state shows; `range_too_long` renders its own message.
The default `valid` cohort hides voided rows;
`voided` is an explicit alternative, never combined with `include_voided` or
`pending_result`. Code+badge mark voided samples. The current API does not expose
their void reason/author; that provenance remains a backend gap.

Queries use the existing organization/session fence and authorization keys,
AbortSignal and no previous-cohort placeholder. Source detail state remounts on
identity/authorization changes. No shell center is silently substituted into an
API-provided source filter.

| Criterion                                                                                                                 | Evidence                            |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Wilson/n/target, measured zero vs missing denominator, partial API week, equivalent table and exact source filters        | `W54Page.test.tsx`                  |
| Both route permissions and indistinguishable unavailable area filter                                                      | `W54Page.test.tsx`                  |
| Scope transition discards the old dashboard before a held response resolves                                               | `W54Page.test.tsx`                  |
| Cohort whitelist/default, no conflicting legacy flags and exact paging/filter request                                     | `prevalence-samples-query.test.ts`  |
| Explicit voided badge, paging and scope loss clearing rows/detail                                                         | `W54SamplesPage.test.tsx`           |
| Actual dashboard → positive sample detail → back, keyboard focus return, light/dark es-MX/en, axe and 320px expanded text | W54 cases in `web/e2e/w-53.spec.ts` |

Release/intervention context, a multi-quadrant overlay/map and complete W55/W56
figure contracts remain #122; see [audit](../../../../docs/dashboards-169.md).
No formula, threshold, dependency or endpoint is invented.

Existing APIs verified against [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/reference/useQuery),
[React](https://react.dev/reference/react/useMemo) and
[Recharts](https://recharts.github.io/en-US/api/Line/).
Modern Web Guidance `responsive-table` informed semantic headers and the named,
keyboard-scrollable region: "Use standard `<table>` elements". The project's
shared scroll/table primitives and tokens take precedence over optional stacked
table styling.
