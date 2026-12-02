# W55 operations and W56 comparison (#169)

`/dashboards/operations` reads `GET /api/v1/dashboards/operations/` and
`/dashboards/comparison` reads `GET /api/v1/dashboards/compare/?metric=&group_by=` through the
generated client. Both reuse the W54 filter bar (period, center, quadrant in the URL; no
granularity) and the session/organization query fence. The browser only formats: values, units,
numerator, denominator, exclusions, partial flag, cutoff and `link_filters` are the API's.

- **Reasons, never silent gaps.** A null value renders "—" plus the reason code mapped to
  `figures.reason.*` (`zero_denominator`, `source_permission_denied`, `quadrant_not_applicable`,
  `missing_source_endpoint`, `historical_snapshot_unavailable`); an unknown code gets a generic
  explanation. A count of zero renders "0" with no reason.
- **Every number is a link.** `figure-link.ts` sends the exact filters to
  `/dashboards/operations/sources?endpoint=...` (schedule, shifts, incidents, fuel loads; any other
  endpoint is plain text) or, for prevalence rows, to `/dashboards/prevalence/samples`. The sources page reads that list
  in `dashboard=operations` mode (`dashboard_sources`, or `results` for fuel), server paged.
  Numerator, denominator and fuel exclusions use their own `numerator_link_filters`,
  `denominator_*` and `cohort` facets.
- **Comparison.** One metric across centers or quadrants, a bar chart plus its keyboard-scrollable
  `ChartDataTable` (open by default, same server rows). Previous and change show "—" with the reason when
  null (current-state metrics carry `historical_snapshot_unavailable`). Change is sign + arrow +
  words, in a neutral tone. Prevalence rows keep the Wilson 95 % interval.
- **Laboratory indicators** (positive index, eggs per ovitrap) stay on the legacy
  `/analytics/comparison/` view, now at `/dashboards/comparison/laboratory`.
- **Epi week.** The operations and compare responses carry no `epi_week`, so the period is shown
  as the API's inclusive dates; the week label is never derived in the browser (W54 does get it
  from its API and formats it).
- **Gaps.** No chart on W55: the figures API has no series, only totals. Supply and sync are
  shown unavailable (`missing_source_endpoint`) until a source exists.

Evidence: `Figures.test.tsx` (zero vs unavailable, reasons, exact links, partial, null
previous/delta, permission-filtered metrics, source page request and unknown source).
