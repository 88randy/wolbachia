# Analytics

Read-only dashboards use `analytics.*.read` and the exact paired center/quadrant
grant of the requested action. The legacy `/api/v1/analytics/entomology/` response
and formulas remain unchanged.

## MetricSnapshot (#457, decision 223)

`POST /api/v1/metric-snapshots/` freezes one metric (`prevalence` or a larval metric),
area and epi week by calling the live selectors (`prevalence_dashboard`, `larval_dashboard`)
over the week, then appends `revision + 1` under `lock_organization_configuration` (a busy
lock answers `429`). Rows are insert-only (model guard plus DB trigger); a later void changes
the live dashboard but never a stored snapshot. `GET` lists with server-side filters and is
scoped by `analytics.snapshot.read` and by each metric's own source read grants. New
permissions reach organizations created later; for existing ones run
`python manage.py seed_organization_defaults --organization <slug> --apply`. Tests: `test_metric_snapshot_457.py` (synthetic fixtures;
approved scientific figures need the owner's source).

## B-26 prevalence (#122, partial delivery)

`GET /api/v1/dashboards/prevalence/` adds the typed figure contract for W54.
It requires both `analytics.wolbachia.read` and `sample.read`; each independently
covers the retained sample and its genuine Reading/Lot/Release source with a
complete paired grant. The same classified SQL population powers the compatible
`/wolbachia-samples/?dashboard=prevalence` drill-down before filtering and paging.

The response contains a total `metric` and `series:[{period,epi_week?,metric}]`
over inclusive organization-local dates, grouped by day or ISO/MMWR week. Weekly
items include `epi_week` (`YYYY-Www`) for their period under the organization's
ISO/MMWR convention; daily items omit it. Every figure includes percent value,
positive/tested numerator/denominator, `n`, explicit
exclusions, neutral empty bands, partial state, observation cutoff, exact source
filters, Wilson 95% bounds and the informational OP10 80% target. Empty buckets
are unknown; valid negatives produce real zero. A repeat uses only its current
attempt. Classification distinguishes voided/unapplied, unreceived, received with
no attempt, invalid and disputed. No current aggregate is a frozen report.

See [API conventions](../../docs/api-conventions.md#prevalence-read-model-b-26-122-partial-delivery)
for the complete wire and [initial audit](../../docs/dashboard-read-models.md)
for the remaining B-26 scope. #411 owns persisted bands and #414 owns full W53;
no parallel policy storage, B-23 data, larval index or pending pupal formula is added.
The new contract does not replace existing legacy analytics response shapes.

## B-26 operations and comparison (#122, partial delivery)

`/dashboards/operations/` exposes the seven existing operations observations as
uniform figures, plus explicit unavailable supply/sync. `/dashboards/compare/`
pages center/quadrant groups for prevalence and each operations metric, including
empty groups and equal-length preceding local-date windows. Grouped SQL keeps
query counts independent of returned groups. Both preserve the legacy
`/analytics/operations/` and `/analytics/comparison/` response shapes consumed by
`web/src/dashboards/`.

The existing source lists accept `dashboard=operations` and the exact figure
filters. Schedule, shifts and reported incidents add `dashboard_sources` pages
with minimal authorized facts while retaining the legacy `results` schema;
fuel retains its normal rows. Source and analytics actions intersect separately,
without combining split grants. Fleet projections cover every retained motorcycle
center with one whole grant per action; they expose no shift work facts and never
claim a quadrant cohort. Fuel additionally applies the fleet policy excluding
provisional evidence. Null ratios have explicit reasons, and unavailable sources
publish no invented links. Pure counts use null denominators, as the explicit
**[ASSUMPTION]** in [API conventions](../../docs/api-conventions.md) records.

The retained legacy laboratory comparison now filters blind current counts before
grouping, uses effective present nonexcluded paddles and publishes only contributing
counts for actually returned current/previous groups in the W53 waiting numeric
transaction. No new laboratory reader or formula is introduced in the typed
comparison. The separate legacy entomology chart reader is not reused here.

Focused suites: `test_analytics_operations_122.py`, `test_analytics_compare_122.py`
and `test_analytics_comparison_legacy_122.py`, plus the existing prevalence/W53 and
source-domain regression suites. PostgreSQL project `wolbachia-122ops` uses verified
loopback port `55612`; finish with `docker compose -p wolbachia-122ops -f
backend/compose.yaml down -v`. No model, migration or index is added. Remaining
B-26 work is listed in [dashboard read models](../../docs/dashboard-read-models.md).

Focused tests: `test_analytics_prevalence_122.py` and
`test_prevalence_samples_122.py`, together with existing W53, analytics and B-21
tests. Use isolated compose project `wolbachia-122` and its verified free port;
this delivery used `55438`. Remove its stack/volume with `down -v` after testing.

## W53 laboratory dashboard

`GET /api/v1/dashboards/entomology/?week=&center=&quadrant=&page=&page_size=`
requires `analytics.entomology.read`. `week` is `YYYY-Www` and defaults to the
current organization-local epi week under its ISO or MMWR convention. An explicit
label is validated against the current convention first, then the alternate
supported convention so an older retained week remains reachable after a switch.
Labels invalid under both return `400 validation_error` on `week`; foreign or inaccessible
center/quadrant filters return `404`. Both dimensions intersect. Page numbers start
at 1; page size is at most 200 and otherwise uses the standard API default.

The response contains `cutoff`, `week`, `partial_week`, `bands`, `previous_bands`, `totals`, `previous_totals` and
`blocks`. `blocks` is `{count,next,previous,results}` ordered by block code and UUID,
with only the requested page loaded. Totals cover the entire filtered week.
`previous_totals` uses the same metrics and area filters for the preceding epi week;
it is null when that week has no effective visible reading cohort. Measured zero
counts remain zero, while an unavailable average remains null. ISO/MMWR year
boundaries follow the convention used to resolve the selected week. Both weeks
apply the same visibility rules and publish their numeric disclosures together.
Each block includes `block_id`, `block_code`, `quadrant_id`, `quadrant_code` and
the same laboratory aggregate fields as totals:

| Field | Meaning |
| --- | --- |
| `counted` | Eligible paddles with a current, visible laboratory count. A measured zero counts. |
| `positive` | Those current laboratory counts whose value is greater than zero; never the courier's Yes/No observation. |
| `eggs` | Sum of those current laboratory counts. |
| `excluded` | Effective present paddles with retained `is_index_excluded` provenance. These do not enter the average, even if counted in the laboratory. |
| `missing_count` | Other effective present paddles without a current laboratory count, including rejected or voided results. |
| `eggs_per_counted` | `{value,numerator,denominator,reason}`. Reuses the existing laboratory average: eggs/counts, rounded to one decimal. A zero denominator returns `value:null, reason:"zero_denominator"`. |
| `link_filters` | Totals and blocks retain `week` and the selected `center`/`quadrant`. Human codes belong in browser routes; internal block UUIDs are not navigation parameters. |

The population uses effective field sources whose retained `epi_week` equals the
requested label, exactly as `/readings/` and `/egg-counts/` do. Changes to the
organization's timezone or ISO/MMWR convention never rebucket prior captures or
rewrite their week. Current organization settings determine the default week;
partial-week display uses the current local day and the matching convention's
week span. Voided or unapplied sources and absent paddles do not contribute. Hidden
blind-QA counts are removed before aggregation, missing-state inference, block
count and pagination. A successful delivery records the existing laboratory
numeric disclosure for every contributing count under the same actor and
organization transaction; unrelated permission grants do not widen analytics.

`partial_week` is true until the requested week has ended locally, including
future weeks. `bands` uses the organization's immutable BandVersion history at
the week-end instant, capped at the observation cutoff; `previous_bands` resolves
the preceding week independently. No configured bands (or an effective empty
withdrawal) means neutral empty lists. W53 displays configured protocol/range
legends for ICP/IRP/Breteau, whose actual figures still require B-23. No biological
thresholds, pupal formula or classification is inferred from sample designs or
applied to egg averages. `eggs_per_counted` is an existing
observational average, not a scientific risk certification.
It uses the current `LabResultRevision.count` first-pass observation, as the
legacy average does; a pending independent QA obligation is not certification.
It does not substitute a separate second/third recount selection or describe the
result as a validated final biological index.

### Trend and breakdown (#414)

`weeks=` (1–26, default 8) returns `trend`, the selected week and the preceding ones,
oldest first, from one query grouped by retained `epi_week`. Missing weeks are
filled with `readings: 0` and a null average (a gap, not a zero); `partial_week` is
per week. `group_by=quadrant|center` (default quadrant) returns the paged
`breakdown` of the selected week, paged by `breakdown_page`; each row's
`link_filters` adds its own center/quadrant. Both reuse `visible_readings` (scope,
effective sources, blind QA) and `aggregates()`, and their counts are disclosed with
the rest. Tests: `tests/test_analytics_entomology_414.py` (gaps/partial, grouping,
grant/organization isolation, constant query count).

## Drill-down

Existing list reads support the complete route without another backend transport:

1. Resolve a human block code with `/blocks/?code=` when its UUID is not known.
2. List `/sampling-points/?block=<UUID>` and show human point codes.
3. List `/readings/?point=<UUID>&week=YYYY-Www` and use its `bag_code`.
4. Resolve `/bags/?code=<human-code>` and read `/egg-counts/{lab.count_id}/` for the
   numeric count, under the laboratory's own current authority and blind-QA rules.

`/bags/{human-code}/trace/` provides provenance but deliberately contains no
numeric egg counts. Navigation uses human codes; internal IDs serve API lookups.

## Focused verification

From the repository root with an already provisioned isolated project
`wolbachia-38c`, PostgreSQL on a verified free port (55760 in this run):

```powershell
$env:DJANGO_READ_DOT_ENV_FILE = "false"
$env:DJANGO_SETTINGS_MODULE = "config.settings.test"
$env:DATABASE_URL = "postgres://wolbachia:wolbachia@127.0.0.1:55760/wolbachia"
$env:REDIS_URL = "redis://127.0.0.1:6379/0"
uv run --directory backend --frozen python -m pytest tests/test_analytics_entomology_38.py tests/test_analytics_dashboards.py --reuse-db --durations=10
```

The focused tests cover laboratory rather than field arithmetic, lagged/missing/
voided exclusions, block links and pagination with query counts independent of
returned page rows after warming both requests, previous-week cohorts and calendar
rollovers, null averages, exact analytics scope, blind visibility and
durable numeric disclosure, local ISO/MMWR defaults and retained source weeks
after organization calendar changes.
The W53 suite reuses fixtures from `tests/conftest.py`.
The backend's default pytest `testpaths = ["tests"]` discovers both suites without
changing test discovery or CI configuration. Test settings use an in-memory cache;
no Redis service is needed. Finish by removing the isolated stack and volume with
`docker compose -p wolbachia-38c -f backend/compose.yaml down -v`.
