# Dashboard read models (#122)

## Audit and delivery boundary

The initial audit compared the current backend and tests with B-26, live #122,
merged W53 PR #409 (#38), #411, #414 and the consumer contract in #169.

| Criterion | Existing implementation | Gap / delivery |
| --- | --- | --- |
| W53 laboratory observations | Scoped current counts, exclusions, retained epi weeks, previous week, blind-QA disclosure and paged blocks | Preserve #409. Full figure metadata and exact exclusion drill-down remain. Trends/grouping/full design belong to #414. |
| Prevalence | Valid positive/negative attempts and Wilson percentages in legacy charts | This delivery adds a typed figure, uncertainty, exclusions, partial periods and reproducible source filters. |
| Operations | SQL aggregates of tasks, incidents, shifts and fuel | Uniform metadata, exact source links and fleet/supply/sync availability remain. Center-level fleet sources cannot pretend to support quadrant filtering. |
| Comparison | Legacy center/quadrant comparisons | Uniform metadata, prevalence/context and complete source filtering remain. Legacy laboratory readers need the current blind-QA publication policy before reuse. |
| Bands | W53 explicitly returns no bands; no persisted storage | Keep neutral empty bands. #411 owns the single versioned storage; do not introduce a parallel model. |
| Larval / pupal | No B-23 survey source | Unavailable. No ICP/IRP/Breteau from ovitraps; no pending pupae/IPP/ICPP formulas. |
| Historical / frozen reports | Immutable domain source facts | Current aggregates are not frozen reports. MetricSnapshot, historical bands and frozen report separation remain. |
| Acceptance tests | W53 has numeric, calendar, blind-QA and query-growth coverage; other dashboards mostly empty smoke tests | This delivery adds prevalence fixtures, scope, list round trips, Wilson references and query bounds. |

This is a coherent partial delivery, **Refs #122**. It does not complete B-26 or
unblock every W54-W56 requirement of #169. No web screens or schema migrations.

## Implementation plan

1. Add failing prevalence contract and source-list tests using genuine B-21 facts.
2. Share one SQL cohort selector between the new dashboard and the compatible
   sample list. Intersect both analytics and source-list authority over retained
   and actual source context; never combine center/quadrant pairs across grants.
3. Add the typed prevalence route with the existing Wilson calculation and
   organization-local date/week buckets. Return empty buckets as unknown.
4. Validate focused PostgreSQL suites, Ruff, format, mypy, migration drift,
   schema/client regeneration twice, pre-commit and high-risk review.
5. Commit and open the authorized PR with the remaining criteria explicit.

Prefer reuse of canonical sample/result facts over materialized snapshots here:
there is no frozen-report consumer in this slice. A second bands store would
conflict with #411. Extending the legacy chart response would also affect existing
clients without providing a typed figure contract for #169.

## Prevalence contract

The API contract and consumer limitations are documented in
[API conventions](api-conventions.md) and
[analytics](../backend/analytics/README.md).

Primary references: [Django conditional aggregation](https://docs.djangoproject.com/en/5.2/topics/db/aggregation/)
and [NIST Wilson confidence intervals](https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm).
The implementation reuses the locked Django 5.2 stack and existing 95% Wilson
helper (`z=1.96`, percentages rounded to one decimal); no dependency is added.
