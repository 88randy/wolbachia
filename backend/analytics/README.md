# Analytics

Read-only dashboards use `analytics.*.read` and the exact paired center/quadrant
grant of the requested action. The legacy `/api/v1/analytics/entomology/` response
and formulas remain unchanged.

## W53 laboratory dashboard

`GET /api/v1/dashboards/entomology/?week=&center=&quadrant=&page=&page_size=`
requires `analytics.entomology.read`. `week` is `YYYY-Www` and defaults to the
current organization-local epi week under its ISO or MMWR convention. An explicit
label is validated against the current convention first, then the alternate
supported convention so an older retained week remains reachable after a switch.
Labels invalid under both return `400 validation_error` on `week`; foreign or inaccessible
center/quadrant filters return `404`. Both dimensions intersect. Page numbers start
at 1; page size is at most 200 and otherwise uses the standard API default.

The response contains `cutoff`, `week`, `partial_week`, `bands`, `totals` and
`blocks`. `blocks` is `{count,next,previous,results}` ordered by block code and UUID,
with only the requested page loaded. Totals cover the entire filtered week.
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
| `link_filters` | Totals retain `week` and the selected `center`/`quadrant`; blocks retain `block` UUID and `week`. |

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
future weeks. `bands` is currently empty: there is no persisted organization band
configuration. No biological thresholds, ICP/IRP/Breteau, pupal formula or risk
classification is inferred from sample designs. `eggs_per_counted` is an existing
observational average, not a scientific risk certification.
It uses the current `LabResultRevision.count` first-pass observation, as the
legacy average does; a pending independent QA obligation is not certification.
It does not substitute a separate second/third recount selection or describe the
result as a validated final biological index.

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
`wolbachia-38`, PostgreSQL on 55670 and Redis on 56670:

```powershell
$env:DJANGO_READ_DOT_ENV_FILE = "false"
$env:DJANGO_SETTINGS_MODULE = "config.settings.test"
$env:DATABASE_URL = "postgres://wolbachia:wolbachia@127.0.0.1:55670/wolbachia"
$env:REDIS_URL = "redis://127.0.0.1:56670/0"
uv run --directory backend --frozen python -m pytest analytics/tests/test_entomology.py --reuse-db --durations=10
```

The focused tests cover laboratory rather than field arithmetic, lagged/missing/
voided exclusions, block links and pagination with query counts independent of
returned page rows, null averages, exact analytics scope, blind visibility and
durable numeric disclosure, local ISO/MMWR defaults and retained source weeks
after organization calendar changes.
The backend's default pytest `testpaths = ["tests"]` does not discover this scoped
suite; it must be named explicitly. No CI configuration is changed here.
