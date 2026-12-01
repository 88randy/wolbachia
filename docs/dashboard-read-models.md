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
| Bands | #411 adds organization-scoped immutable BandVersion history in rules, W62 administration and dated W53 legends | No default values (OP07). ICP/IRP/Breteau figures require B-23; never classify egg counts with larval bands. |
| Larval / pupal | No B-23 survey source | Unavailable. No ICP/IRP/Breteau from ovitraps; no pending pupae/IPP/ICPP formulas. |
| Historical / frozen reports | Immutable domain source facts; #411 retains dated band history | Current aggregates are not frozen reports. MetricSnapshot and frozen report separation remain. |
| Acceptance tests | W53 has numeric, calendar, blind-QA and query-growth coverage; other dashboards mostly empty smoke tests | This delivery adds prevalence fixtures, scope, list round trips, Wilson references and query bounds. |

The initial #122 delivery remains partial B-26 and does not unblock every W54-W56
requirement of #169. #411 subsequently adds one BandVersion table and the small
W62/W53 configuration surfaces. Current aggregates remain distinct from frozen
reports. #425 projects source void provenance into sample list/detail reads.

## Prevalence contract

The API contract and consumer limitations are documented in
[API conventions](api-conventions.md) and
[analytics](../backend/analytics/README.md).

Primary references: [Django conditional aggregation](https://docs.djangoproject.com/en/5.2/topics/db/aggregation/)
and [NIST Wilson confidence intervals](https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm).
The implementation reuses the locked Django 5.2 stack and existing 95% Wilson
helper (`z=1.96`, percentages rounded to one decimal); no dependency is added.
