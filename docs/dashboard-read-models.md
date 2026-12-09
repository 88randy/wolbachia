# Dashboard read models (#122)

## Audit and delivery boundary

The initial audit compared the current backend and tests with B-26, live #122,
merged W53 PR #409 (#38), #411, #414 and the consumer contract in #169.

| Criterion | Existing implementation | Gap / delivery |
| --- | --- | --- |
| W53 laboratory observations | Scoped current counts, exclusions, retained epi weeks, previous week, blind-QA disclosure and paged blocks | Preserve #409. Full figure metadata and exact exclusion drill-down remain. Trends/grouping/full design belong to #414. |
| Prevalence | Valid positive/negative attempts and Wilson percentages in legacy charts | This delivery adds a typed figure, uncertainty, exclusions, partial periods and reproducible source filters. |
| Operations | SQL aggregates of tasks, incidents, shifts and fuel | Typed figures share exact paged source cohorts, intersect source authority, distinguish unavailable supply/sync, and reject quadrant claims for fleet facts. |
| Comparison | Legacy center/quadrant comparisons | Added paged current/previous prevalence and operations figures. Legacy laboratory comparison now uses W53 blind publication and consistent exclusions. Release/intervention context remains. |
| Bands | #411 adds organization-scoped immutable BandVersion history in rules, W62 administration and dated W53 legends | No default values (OP07); unconfigured bands remain neutral. Keep the single versioned store. ICP/IRP/Breteau figures require B-23; never classify egg counts with larval bands. |
| Larval / pupal | `/larval-surveys/` (#119, decision 206) delivers per-survey indices; dashboard cohorts over it are pending in #122 | No ICP/IRP/Breteau from ovitraps. `GET /dashboards/larval/` (#457) sums live (non-voided) raw counts per window and period and evaluates each adopted metric once; unadopted metrics return `value:null, reason:protocol_not_verified`. Same action and scope as `/larval-surveys/` (`larval_survey.read`); never classified with bands. |
| Historical / frozen reports | Immutable domain source facts; #411 retains dated band history | Current aggregates are not frozen reports. `MetricSnapshot` (#457, decision 223) freezes one metric, area and epi week through the same selector (`/metric-snapshots/`); each re-freeze appends a revision and later voids never change it. Frozen report documents remain separate. |
| Acceptance tests | W53/prevalence have numeric, calendar, blind-QA and query-growth coverage | Added prevalence fixtures, Wilson references, operations/comparison worked sources, scope pairs, list round trips, unavailable dimensions, blind publication and query budgets. |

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

## Operations and comparison slice

This #122 slice adds `/dashboards/operations/` and `/dashboards/compare/`
without replacing the legacy `/analytics/operations/` and
`/analytics/comparison/` contracts used by `web/src/dashboards/`. The new
comparison selects `metric` and pages real center/quadrant groups on the server.
Every current and preceding-period figure keeps the source dashboard's
denominator, exclusions, neutral bands and exact list filters.

Implementation sequence:

1. Prove operations cohorts and list round trips with worked fixtures, then
   share those selectors between figures and existing paged lists. Intersect
   analytics authority and each source's own read authority independently.
2. Group prevalence with its existing classified sample population; reuse the
   grouped operations figures for comparison, with no query per returned group.
   Preserve no-data groups, page on the server and validate foreign filters.
3. Protect the legacy laboratory comparison with W53's blind-QA filter and
   waiting numeric-publication transaction before reusing any numeric reader.
4. Verify calendar edges, scope pairs, source equality and query growth on
   isolated PostgreSQL; run static checks and generate the official client twice.

The alternatives were changing legacy shapes or computing each group through a
separate dashboard request. Separate routes preserve current consumers; grouped
SQL keeps query counts independent of the number of groups. No new dependency,
model, migration or source endpoint is needed. Supply and sync figures remain
unavailable when no corresponding list endpoint exists. Center-only fleet
sources cannot represent quadrant-filtered work.

Still outside this slice: frozen report documents (MetricSnapshot itself is #457), approved scientific fixtures (need the owner's source), historical bands and
policy (#411), larval/pupal survey metrics, W53 trends/full design (#414), W53
uniform figure metadata/exact exclusion links, and release/intervention context.
The integrated #411 delivery supplies the dated band history separately; it does
not add historical metric snapshots or frozen reports.

The operations wire and the explicit `dashboard_sources` mode of the existing
lists are in [API conventions](api-conventions.md). Count semantics are marked
**[ASSUMPTION]** there: a count is an exhaustive stored-set count, with no ratio
denominator; coverage and fuel expose their genuine denominators. Provisional
fuel evidence follows the documented fleet source policy and is excluded from
new operational figures, while the legacy chart stays compatible.

The retained legacy `/analytics/entomology/` direct laboratory reader is not
reused here; applying W53 publication to that separate historical route remains
outside this slice. Neither this PR nor the prevalence delivery claims that
cutoff implements a frozen report.
