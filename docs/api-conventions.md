# API conventions (mobile + web)

## Public aggregate disclosure (#439)

The existing `/portal/<org_slug>/`, `/releases-by-week/` and `/coverage/`
routes retain their paths and public activation rules. All responses include
`suppression_policy_version`; home also includes it inside `indicators`.
Home `indicators.values` permits numeric or null values with a corresponding
boolean `indicators.suppressed` map. Weekly rows and coverage areas each include
`suppressed`; protected numerical cells are null. Empty data and a zero lab
denominator are distinct from protected data. `egg_positivity` now uses current
effective, nonvoid, eligible laboratory counts, as W53 does. See
[the shared policy and configurable assumptions](portal-privacy.md) for the
canonical matrix, cross-route margins and independent-QA exclusions.

## Institutional aggregate API (#440)

`GET /api/v1/institution/<indicator>/` accepts only W66
`Authorization: Bearer cq_live_<prefix>.<secret>`. The key determines the
organization, center and optional quadrant. Its endpoint allowlist and current
validity/revocation are checked on every request before its daily quota moves.
There is no session/cookie fallback or caller-selected organization. Responses
reuse the portal's `values`/`rows`/`areas`, cutoff and suppression-policy version;
all responses are private and no-store. Refusals use machine codes:
401 `invalid_key`, `revoked_key`, `key_not_valid_now`; 403
`endpoint_not_allowed`; 429 `rate_limited` with `Retry-After`.
`INSTITUTION_ALLOW_DISABLED_PORTAL` defaults to true; when false, an inactive
organization or disabled portal returns 401 `portal_disabled` without spending
quota. See [W71 request/response examples and audit semantics](institution-api.md).

## W57 scientific export visibility (#121 checklist)

`GET /api/v1/export/` accepts explicit `include_voided` (default false).
Readings require an applied source; default output excludes source voids and
lab output excludes voided counts. Requested void inclusion adds a `voided`
column for readings/lab results, while unapplied sources and actor-hidden blind
counts remain excluded in both CSV and XLSX. Numeric deliveries append the
existing independent-QA disclosure receipts; permission, scope, visibility and
current transfer eligibility are rechecked before delivery, without KMS under
SQL locks. See [selection, file and disclosure details](official-exports.md).

The #120 checklist adds optional `purpose` to the same GET query, from actual
`DataTransferAuthorization.purpose` choices (currently `uieb_shipment`). Omitted
or blank purpose leaves `operator_rfc` empty with `note=rfc_not_authorized`.
Every prepared and delivered RFC requires a live exact recipient/purpose/field
and center/quadrant authorization; null quadrant grants are not wildcards.
Unregistered HTTP purposes return coded 400; internal mismatches fail closed.

## Operations and comparison figures (B-26, #122 partial delivery)

`GET /api/v1/dashboards/operations/` requires `analytics.operations.read`.
Inclusive organization-local dates, granularity and scoped center/quadrant UUIDs
use the prevalence filter conventions below, with a default window of 28 days.
Response: `{cutoff,filters,figures:{<metric>:<figure>}}`. The existing
`/analytics/operations/` chart/indicator response remains unchanged.

Every figure has `value,unit,numerator,denominator,reason,exclusions,bands,
partial,cutoff,link_filters`. Available sources add `source_endpoint`;
coverage also supplies `numerator_link_filters`, and fuel supplies
`denominator_source_endpoint` and `denominator_link_filters`.
Unavailable figures have null value/numerator/denominator, empty links and a
reason code: `source_permission_denied`, `quadrant_not_applicable` or
`missing_source_endpoint`. No endpoint or operational data is fabricated for
`supply` or `sync`. `bands:[]` is neutral pending #411.

| Metric               | Numerator / denominator and temporal basis                                                                                                          | Existing source                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `tasks_planned`      | Count of scheduled tasks due within the selected local dates                                                                                        | `/schedule/`, `cohort=planned`                                 |
| `tasks_done`         | Count of those tasks completed through the canonical task projection                                                                                | `/schedule/`, `cohort=done`                                    |
| `coverage`           | Completed / planned tasks, percent rounded to one decimal                                                                                           | `/schedule/`, planned denominator and done numerator           |
| `couriers_in_field`  | Count of current open shifts with an active motorcycle use; dates do not clip a current-state count                                                 | `/shifts/`, `cohort=open`                                      |
| `incidents_open`     | Current open reported incidents, including records received before the date window                                                                  | `/incidents/?kind=reported`, `cohort=open`                     |
| `incidents_closed`   | Currently closed reported incidents **received** within the date window; not a count by closing time                                                | `/incidents/?kind=reported`, `cohort=closed`                   |
| `fuel_litres_per_km` | Effective, nonprovisional fuel litres / sum of ended motorcycle-use end-minus-start km, by the shift's local opening date; rounded to four decimals | `/fuel-loads/`, `cohort=fuel`; `/shifts/`, `cohort=kilometres` |

**[ASSUMPTION]** Pure counts describe exhaustive filtered stored sets: zero is a
real count, numerator is that count and denominator is null because no ratio is
defined. Coverage with no planned tasks and fuel with zero km return null and
`reason:zero_denominator`. Fleet facts describe motorcycle use at center level,
never quadrant work. Selecting/grouping by quadrant makes fleet figures
unavailable; their links never claim quadrant filtering. `temporal_basis`
explicitly identifies `current`, `due_date`, `received` or `shift_opened`.
Fuel exclusions are mutually exclusive `voided`, `unapplied`, then `provisional`.
The source fleet policy excludes provisional evidence from operational metrics;
the legacy chart route retains its historical calculation.

Send the exact flat `link_filters` to `source_endpoint`. They include
`dashboard=operations,date_from,date_to,cohort` and applicable area filters.
Each source independently checks its normal read action AND analytics authority
before filtering/count/paging. A single complete paired grant must cover the
actual source for each action; unrelated grants never combine. Fuel additionally
requires both `motorcycle.read` and `shift.read`. Fleet source projections require
one whole center grant per action covering every motorcycle retained by the
shift. They grant no access to that shift's work facts or detail response.
The dashboard validates selected areas against analytics authority: foreign or
analytics-inaccessible references are 404. Missing source authority for an
otherwise visible area makes only that figure unavailable with
`reason:source_permission_denied` and no links. Actual source-list requests
still validate their own authority and return 404 for inaccessible selected
references; absent actions are 403.

For operations mode only, schedule, shifts and reported incidents retain their
legacy page envelope and `results:[]`, adding a typed `dashboard_sources` array
with minimal source facts. `count,next,previous` page that array; count equals
the figure's source count. This explicit projection avoids disclosing unrelated
work/incident details or changing the generated types of existing result rows.
Fuel uses its existing paged `results` because each returned FuelLoad is itself
the authorized source. Fuel exclusion facets use the same links with
`cohort=voided|unapplied|provisional`. Operations schedule reads acquire no
planning writer lock; laboratory numeric reads use waiting locks, never NOWAIT.

`GET /api/v1/dashboards/compare/?metric=&group_by=` accepts `prevalence` and
all operations metric keys above, plus unavailable `supply`/`sync`.
`group_by=center|quadrant` defaults to quadrant. Dates and area filters are the
same; normal `page/page_size` (maximum 200) page real authorized groups ordered
by code and UUID, including empty groups. Response:
`{cutoff,metric,group_by,filters,previous_filters,count,next,previous,results}`.
Each row has `id,center_id,center_name,quadrant_id,quadrant_code,figure,
previous_figure,previous_value,delta`. The preceding window has equal length;
dated figures reuse the source dashboard's exact rules, exclusions and links.
Prevalence retains Wilson 95%, `n` and the informational target. Unknown ratios
have null deltas. For `temporal_basis:current` (`couriers_in_field` and
`incidents_open`), only `figure` is observed. Without a retained historical
snapshot, `previous_figure` has null value/numerator/denominator,
`reason:historical_snapshot_unavailable`, empty `link_filters` and null
`source_endpoint`; `previous_value` and `delta` are null. Changing the date
window does not manufacture past open incidents/shifts.
Dates without representable previous windows return coded 400. These live dashboards give no
as-of replay guarantee; cutoff is the observation instant. A published weekly figure is
frozen with `POST /metric-snapshots/` (`{metric, epi_year, epi_week, center?, quadrant?}`),
which appends `revision + 1`; `GET /metric-snapshots/` filters by `metric`, `center`,
`quadrant`, `epi_year`, `epi_week`. Errors: `403` without `analytics.snapshot.freeze` or the
source read grant over the area, `404` for a foreign area, `400 validation_error`
(`unknown_metric`, `invalid_epi_week`, `center_mismatch`), `429 administration_in_progress`.

The old `/analytics/comparison/?indicator=` response shape remains. Its
laboratory average now applies W53's blind visibility before grouping, counts
only effective present nonexcluded paddles, and publishes disclosures for
current/previous numeric facts actually returned under the same waiting
transaction. The new comparison uses sample and operations sources only.
W53 uniform metadata/exact exclusions, historical policy/frozen reports,
larval/pupal surveys, release/intervention context and #414 remain separate.

## Prevalence read model (B-26, #122 partial delivery)

`GET /api/v1/dashboards/prevalence/` requires both `analytics.wolbachia.read`
and `sample.read`. Each action independently covers the retained sample and its
actual Reading/Lot/Release source under one complete paired grant. Independent
actions intersect; unrelated grants never create new center/quadrant pairs.
Organization comes from the current membership. Unauthorized area filters are
`404`; absent action permissions are `403`; a known empty scope yields no data.

Filters are inclusive organization-local `date_from`/`date_to` (at most 366
days, default 84 days ending today), `granularity=day|week` (default week), and
optional scoped UUID `center`/`quadrant`. The response is
`{cutoff,filters,metric,series:[{period,epi_week?,metric}]}`. Periods are local dates
or organization ISO/MMWR week-start dates, including empty buckets. Weekly items
include `epi_week` (`YYYY-Www`) for that period under the organization's ISO/MMWR
convention; daily items omit it. This projection uses collection time, not
result-entry time, and current result revisions.
Calendar limits that cannot represent a complete local week/next-day UTC bound
(`date_from` before `0001-01-08`, or `date_to=9999-12-31`) return coded `400`.

Every metric has `value`, `unit`, `numerator`, `denominator`, `n`, `reason`,
`exclusions`, `bands`, `partial`, `cutoff`, `link_filters`,
`numerator_link_filters`, `confidence_interval` and `internal_target`.
Numerator is current valid-positive samples; denominator and `n` are current
valid-positive plus valid-negative samples. A repeat of an invalid/disputed
attempt contributes only its current valid result. Counts are samples with a
current valid attempt, never all historical attempts.
`value` and Wilson interval bounds are percentages rounded to one decimal using
the existing Wilson 95% helper (`z=1.96`). Interval metadata always contains
`method:"wilson",level:0.95,lower,upper`. Denominator zero means null value and
bounds with `reason:"zero_denominator"`; an observed negative is a measured zero.

Exclusions are mutually exclusive counts: `voided`, `unapplied`, `unreceived`,
`missing_result`, `invalid`, `disputed`, in that precedence order. Only effective
collected samples enter assay classification. Missing laboratory receipt differs
from a received sample with no attempt. No samples are fabricated for unapplied
events; that exclusion only describes retained source rows if any exist.
`bands:[]` is neutral. #411's ICP/IRP/Breteau bands do not classify prevalence. The internal target is
`{value:80,unit:"percent",informational:true,version:"OP10-v1"}`. This is the
code-versioned OP10 display policy, not a stored organization protocol, a release
stop rule or evidence of establishment. Historical policy storage is still open.

`partial` marks an unfinished local date window. A weekly series bucket is also
partial when the selected window clips either edge of its week. Bucket links
retain those clipped dates, so they never include samples outside the selection.
`cutoff` is the server observation time, not a frozen-report revision or an
as-of replay guarantee. Current results may change between requests.

Send each metric's exact `link_filters` to `/api/v1/wolbachia-samples/` for its
denominator, or `numerator_link_filters` for its numerator. These contain
`dashboard=prevalence`, the inclusive dates and area filters, and
`cohort_status=valid|positive`. The list rechecks both source-aware permissions.
For exclusion records use the same filter set with `cohort_status` set to the
exclusion key; `negative` is also supported. For #169 consumers,
`dashboard=prevalence` without `cohort_status` intentionally includes all cohort
records, including voided rows. These date/cohort filters require the dashboard
flag and cannot be mixed with `pending_result=true` or `include_voided=true`.
The explicit `voided` facet owns that cohort. Existing sample list commands and
ordinary reads retain their wire.

This is a partial B-26 contract for #169. Release and intervention context,
frozen reports and historical bands remain. W53 #409 is
preserved; #414 owns its full design. No larval/pupal source or pending formula
is inferred. See [audit and delivery boundary](dashboard-read-models.md).

## Entomology dashboard (W53, #38)

`GET /api/v1/dashboards/entomology/` requires `analytics.entomology.read` and
applies that action's exact organization/center/quadrant scope before aggregation.
Optional `week=YYYY-Www` follows the organization's ISO/MMWR convention and local
time zone; `center` and `quadrant` are scoped UUID filters. `page`/`page_size`
control block rows, while totals cover the whole selected week. Selection uses
the capture's retained `epi_week`, exactly like the existing reading/count lists;
changing the organization's calendar settings never rebuckets historical rows.
Explicit week labels valid under either supported convention remain queryable.

The response contains `cutoff`, `week`, `partial_week`, `bands`, `previous_bands`, `totals`, `previous_totals` and
`blocks:{count,next,previous,results}`. Each block has its real human code and
`link_filters:{week,center?,quadrant?}`. Totals carry the same selected week/area filters.
`previous_totals` uses the preceding epi week with the same scope and exclusion
rules; it is `null` when that week has no effective visible paddle readings.
Measured zeros remain zero; an unavailable average remains `null`. Both weeks'
numeric disclosures use the existing laboratory publication boundary, with
queries bounded independently of the number of blocks.
Laboratory observations are `counted`, `positive` (current lab value > 0), `eggs`,
`excluded` and `missing_count`. The existing lab average `eggs_per_counted`
includes `value`, `numerator`, `denominator` and `reason`; denominator zero returns
`value:null,reason:"zero_denominator"`. Effective-source, reading-exclusion and
blind-QA rules apply before totals/paging; successful numeric publication records
the existing durable disclosure. See [analytics](../backend/analytics/README.md).

**Trend and breakdown (#414).** `weeks` (1–26, default 8) adds `trend`: one item per
epi week ending at the selected one, oldest first, each with the same counts and
average plus `week`, `partial_week`, `readings` (effective present paddles) and
`link_filters` for that week. A week with `readings: 0` is a gap (null average), never
a zero. `group_by` (`quadrant` default, or `center`) adds
`breakdown:{group_by,count,next,previous,results}` with `group_id`, `group_code`, the
same counts and `link_filters` narrowed to that group; it pages with
`breakdown_page` (and the shared `page_size`). Block rows stay in `blocks`, so
`group_by=block` is rejected (`400`). Both use one grouped query each, so query
counts do not grow with weeks or groups, and their contributing counts join the
same numeric disclosure.

`bands` contains the configured entomology band versions at the selected week's
organization-local closing instant, capped at `cutoff`; `previous_bands` resolves
the previous week independently. Both are empty without configuration. No design
sample becomes a scientific default. This
projection delivers no biological indices: ICP, IRP and Breteau require larval-survey
sources, which ovitrap readings do not supply; the IPO formula remains pending.
No pending pupae/IPP/ICPP computation is introduced. The
original `/analytics/entomology/` contract remains available to existing clients.
Existing paged block, point, reading and laboratory-count endpoints own the
drill-down; record permissions are rechecked independently at every stage.

### Organization entomology bands (#411, W62)

`GET/POST /api/v1/entomology-band-versions/` and
`GET /api/v1/entomology-band-versions/{id}/` use the independent
`entomology_band_version.read` / `entomology_band_version.create` permissions,
seeded only to admin. Organization and author come from the authenticated
membership. Foreign details are `404`. History is server-paged, optionally
filtered by `metric=icp|irp|breteau`, newest effective instant first with stable
creation/revision/id ties. There are no update or delete routes.

Create accepts `{metric,protocol,effective_from,bounds}`. `protocol` is a required
named reference (at most 200 characters), not a claim of scientific validation.
`effective_from` is an organization-local date: today takes effect at receipt,
future dates at local midnight, past dates and dates more than 365 days ahead
are rejected using the existing rule-version field codes. Corrections append a
version, including corrections of the same scheduled date; the greatest scoped
revision wins an equal effective instant. An organization lock serializes revision
allocation; contention is retryable `429 administration_in_progress`.

`bounds` is an ordered list of up to three `{code,lower,upper}` ranges. Codes are
`low|moderate|high`, translated by clients. Numbers must be finite and nonnegative;
lower is inclusive and upper exclusive. The partition starts at zero, has no gaps
or overlaps or duplicate labels, and ends with `upper:null` (unbounded).
Violations return `400 validation_error`, `fields.bounds` code
`invalid_band_bounds`. Unknown metrics or labels return `invalid_choice`.
`bounds:[]` explicitly withdraws bands from its effective instant, without falling
back to an older version. Read versions contain
`{id,metric,revision,protocol,bounds,effective_from,effective_date,created_at,created_by}`.
ORM and PostgreSQL both reject historical updates and deletes.

W53 `bands` and `previous_bands` resolve the latest version for each metric
at that figure's instant, omitting empty withdrawals. Empty lists remain neutral.
No bands are seeded, including in demo seeds (OP07). W62 accepts administrator
values without inventing biological thresholds. Until B-23 supplies the actual
ICP/IRP/Breteau figures, W53 displays the protocol/range legend and explicitly
marks those figures unavailable. Larval bands never classify `eggs_per_counted`.

Implementation references: [Django constraints](https://docs.djangoproject.com/en/5.2/ref/models/constraints/)
and [DRF serializers](https://www.django-rest-framework.org/api-guide/serializers/).

## Manual egg annotations (W35)

The existing `POST /api/v1/bags/{id}/counts/` command accepts optional
`annotation: {upload_id, marks, tool_version, elapsed_seconds?}`. The existing
same-Bag count replacement in `POST /egg-counts/{id}/void/` accepts the same
payload. The server derives `value = len(marks)`; an explicitly different value
returns `validation_error` with field code `lab_annotation_value_mismatch`.
Numeric-only commands retain their existing behavior. All commands retain the
original UUID idempotency, CAS revision, plausibility confirmation and saved
`next_bag` result. Count, annotation and private attachment commit atomically.
Lab facade command JSON bodies are limited to 2 MiB: `CONTENT_LENGTH` above
2,097,152 bytes returns `413 payload_too_large` before JSON parsing. The mark
list limit is checked before validating any child mark.

Use the existing private upload flow with `purpose: "egg_annotation"` on
authorization. This purpose permits JPEG, PNG and single-frame WebP, up to the
existing 10 MiB and 25 megapixel ceilings; other parent types keep their existing
formats. Finalization exposes verified oriented `image_width`/`image_height`.
Sanitization failure is terminal for that upload UUID: subsequent finalize calls
return the retained validation code without decoding again; renewal state is `failed`.
Creation requires `egg_count.create` plus `field.upload` over the actual Bag
scope. Verification and storage I/O finish before the count transaction.

`marks` is a list of at most 5,000 entries, mixing
`{kind:"box", x:int, y:int, w:int, h:int}` and
`{kind:"point", x:int, y:int}`. Coordinates use verified, EXIF-oriented image
pixels with top-left origin. Points require `0 <= x < image_width` and
`0 <= y < image_height`. Boxes additionally require positive `w,h`,
`x+w <= image_width` and `y+h <= image_height`. Boolean, fractional, unknown-kind,
extra-field and outside-image inputs are rejected; the server never clamps
training coordinates. The UI rounds/clamps gestures before submission.
`tool_version` is nonempty and at most 64 characters; optional
`elapsed_seconds` is a client-measured integer from 0 through 2,147,483,647.

`GET /egg-counts/{id}/annotation/` reads the retained annotation for a count.
`GET /egg-annotations/` uses server paging and accepts exact Bag `code`, `author`
(User UUID), `created_from` (inclusive timestamp) and `created_before` (exclusive
timestamp). `GET /egg-annotations/{id}/` uses the annotation public UUID.
All reads require current `egg_count.read`, including the existing paired scope
and independent-count visibility policy, before filtering/counting/paging.
Foreign or inaccessible objects are opaque 404s. `annotation_id` on count
projections is optional/nullable for compatibility with previously saved replies.
The annotation supplies `image_url` through the existing authorized attachment
download; private source bytes are never exposed. Voiding a count retains its
annotation and image. A photo-backed correction creates a new annotation.
The annotation's sole public identifier is `id`.

## Training dataset exports (W72)

Every action requires current `egg_annotation.export`, granted only to seeded
admins by default. Organization comes from the authenticated membership; neither
the request nor the route accepts an organization ID. Selection applies current
whole paired export scope, date/author/voided filters, without blind-QA filtering.
Creating the export explicitly discloses every sealed count to its requester:
`annotation_export` numeric receipts commit atomically with the selection,
making the requester ineligible for blind recounts of those Bags
(`lab_recount_disclosed`). This happens before dispatch, including failed jobs.
Other readers retain blind visibility before page counts and archive access.
An export is indivisible: if any selected annotation becomes inaccessible,
list/detail/download conceal it. Admins with this permission may see/download
every currently accessible export in their organization, regardless of requester;
each download is logged. New requester polls need no numeric publication;
historical requests retain disclosure on their first numeric delivery. For other
authorized readers, ready/expired totals publish only selected counts missing the
existing actor/count disclosure receipt. Subsequent polls of the same immutable
exports perform no disclosure writes or materialization of already disclosed counts.

| Method and path                                         | Contract                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/lab/egg-annotation-exports/`              | `{date_from, date_to, author?, include_voided?: false, format}` with format `coco` or `yolo`; returns `201` with the job projection. Dates are inclusive organization-local days, at most 366 days. `author` is an optional same-organization User UUID or null. At most 5,000 images and 2 GiB of verified image bytes are selected; at most one active request per requester and two per organization. |
| `GET /api/v1/lab/egg-annotation-exports/`               | Standard server page-number pagination (`page`, `page_size`), newest creation time/UUID first.                                                                                                                                                                                                                                                                                                           |
| `GET /api/v1/lab/egg-annotation-exports/{id}/`          | One currently authorized job projection.                                                                                                                                                                                                                                                                                                                                                                 |
| `GET /api/v1/lab/egg-annotation-exports/{id}/download/` | Ready ZIP stream, `Content-Disposition: attachment`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`; one immutable actor/time download receipt per authorized delivery.                                                                                                                                                                                                           |

The projection has `id`, `created_at`, `date_from`, `date_to`, `author` (nullable),
`include_voided`, `format`, `status`, `image_count`, `box_count`, `point_count`,
`error_code`, `size_bytes` (nullable) and `sha256`. Result counts/size/hash are
available when ready; expired facts retain the ready counts without a downloadable
object. Queued/running/failed facts retain zero counts and no result. Status
transitions append immutable facts: `queued -> running -> ready | failed` and
`ready -> expired`.
Selections and voided flags are fixed when requested, before asynchronous work;
later annotation creation or voiding does not alter the selected dataset.
Creation uses the existing `export` throttle, downloads use `export_download`
(30/hour), and polling uses the ordinary read allowance. Foreign/inaccessible jobs are
opaque `404`; missing permission is `403`. Errors contain codes/params only:
invalid/reversed/over-366-day dates use field code
`annotation_export_date_range` (`max_days: 366`); oversized selections use
`annotation_export_too_many_images` (`max_images: 5000`) or
`annotation_export_too_many_bytes` (`max_bytes: 2147483648`). These follow the existing
`400 validation_error` field envelope. Concurrent active requests are refused
inside the organization-locked create transaction with `annotation_export_in_progress`.
Download before ready returns
`409 annotation_export_not_ready`. A failed task retains
`error_code: annotation_export_failed`, never exception text or private paths.
An inactive requester or removed permission causes a retained
`annotation_export_requester_unauthorized` failure. Beat
recovers queued/running requests older than the 1,860-second hard time limit plus
120 seconds as `annotation_export_timed_out`. Ready archives expire after
`ANNOTATION_EXPORT_RETENTION_DAYS` (default 7); expiry deletes bytes and appends
`expired` while retaining every historical row. Expired downloads return
`annotation_export_expired`. Clients can create a new request with identical filters.

The web is authenticated by session cookies and uses a same-origin download
anchor; it does not fetch the archive into a Blob or put credentials in a URL.
Headerless cookie downloads resolve a current active membership of the export's
organization before applying ordinary permission/scope checks. The download
checks stat size against the immutable ready fact, verifies SHA-256 while
streaming, and aborts on mismatch. HEAD does not append a download receipt.

One archive contains only verified sanitized images named with annotation public
UUIDs. COCO has `annotations.json`, images, consistent detection IDs, pixel bbox
and area, category 1 `aedes_egg`, `iscrowd: 0`, AedesVision/export/UTC metadata and
empty licenses. YOLO has image/label pairs, class 0 normalized center `xywh` to
six decimals, `classes.txt`, and relative `data.yaml` paths (no `path`,
`train: images`, `val: images`, `nc: 1`, `names: [aedes_egg]`). This is an unsplit
export; a consumer creates an independent validation split before training.
Both contain `points.json` as
`{"images":[{"image_id":1,"file_name":"images/<UUID>.<ext>","points":[[x,y],...]}]}`
in pixels, a minimal `manifest.csv`, and a schema/policy `README.txt`.
Points never become boxes; point-only images remain present with empty YOLO
labels. Manifest columns are `image_file,annotation_id,count_id,box_count,point_count,voided,created_at`
(UTC). Archive metadata contains no author identifiers/names, organization IDs,
locations, Bag/ovitrap codes or original filenames. Voided counts are excluded
by default; explicit inclusion retains their captured manifest flag.
There are no personal data in metadata, file names or manifest; photos may still
show handwritten codes or labels. W72 and the archive README disclose this limitation.
See [the format/storage details](../backend/lab/README.md#training-dataset-exports-w72)
and [decision 177](decisions.md).

## UIEB shipment source and material delivery (#118)

`GET/POST /uieb-shipments/` and `GET /uieb-shipments/{id}/` expose the versioned
`source-projection-v1` described in [shipments](../backend/lab/shipments/README.md).
Creation takes `{source_ids, cutoff, recipient_institution?, supersedes_id?, reason?}`;
correction appends a linked shipment with a normalized reason, preserving the old
snapshot/hash. A voided source or later lot version flags supersession. This is
source data only; B25 owns the authoritative template, PDF and preview mechanics.
Sample sources use the canonical #117 collection with `source_ref: {kind: reading|lot|release, id: UUID}`. Shipment pins retain origin/source snapshots, GPS and collector/clocks; selection uses the retained and current source scope rather than an inventory reception location.
Current B24 eligibility is checked on every response. RFC is blank with an omission
code even when eligible until the protected #100 source exists; no RFC is stored
in the snapshot or general cache.

Material requests use `GET/POST /material-requests/`, detail reads and
`POST /{id}/cenaprece-notification/ {reference,date,evidence_ids}` then
`POST /{id}/deliver/ {command_id,signature_upload_id,expected_revision}`. Creation
takes `{recipient_institution,lot_id,location_id,piece_id?,quantity,unit_version_id?}`
and pins a genuine positive custody unit at the real location; an unambiguous unit
is selected automatically. Every notification upload increments revision; delivery/void
each increments it. Notification proof and delivery signature must be separate
verified owned/device-matching uploads. The canonical private parent is
`material_request`; downloads recheck `material_request.read`. Exact authorized
delivery retries return the original receipt without a second debit. Missing
notification/evidence, stale revision, changed command or unsafe stock returns
the existing coded409 envelope with safe `blocked_by`; contention is retryable429.

Read/create/void actions use `shipment.*` or `material_request.*`; notification is
`material_request.notify`, delivery is `material_request.deliver`. Complete actual
scope vectors are authorized before list count/page and again beneath the shared
Organization arbiter on writes. Lists support scoped exact code, center/quadrant,
created_at/code ordering and `include_voided`. Open resources accept
`POST /{id}/void/ {reason}` with normalized10-visible/1000-stored text; delivered
requests return409 until genuine compensation exists. These HTTP commands add no
FieldEvent, sync result code, queue or history producer. No sync status is changed.

Single contract for every client. Source of truth: OpenAPI schema generated by drf-spectacular; `packages/api-client` is generated from it (`npm run api:generate`), and CI fails a PR whose committed schema or client is stale.

## Wolbachia samples (#117 / B-21)

`SampleSnapshot` adds nullable `voided_at`, `voided_by_name`, `void_reason_code`
and `void_reason` (#425). These are all null on a nonvoided sample. A voided
sample retains the actual FieldEvent's catalog code and captured text (including
Other), never a generated reason. The author name is returned only with strict
`user.lookup` authority covering that person's Personnel center/quadrant pair;
otherwise it is null. List and detail share a batched projection, including the
prevalence cohort, with query count independent of the number of authors.

`GET /api/v1/wolbachia-samples/` and `/{id}/` require `sample.read` on the
actual center and applicable quadrant. Lists use page-number paging, exact `code`,
center/quadrant/include_voided, search and strict ordering by code/created_at/
device_time/id. Scope precedes filters/count/page. Organization comes only from
the current membership/pinned device session; foreign references are opaque404.
Web commands retain session-cookie authentication and CSRF.

`POST /wolbachia-samples/{id}/receive/ {command_id}` requires `sample.receive`.
`POST /wolbachia-samples/{id}/results/` requires `sample.result_create` and takes
`{command_id,status,result,method_version,repeat_of?}`. Status is valid, invalid or
disputed. Valid requires explicit positive/negative; invalid/disputed require null.
A real receipt precedes all attempts. The first attempt omits repeat_of; a repeat
must name the latest invalid/disputed attempt. A valid final cannot be silently
replaced, even by a new invalid attempt. No PATCH/DELETE exists. Wrong state or
command identity returns409 sample_state_conflict with safe blocked_by; contention
uses the existing retryable429 lab_in_progress.

Command responses contain only `{sample_id,receipt,attempt}` with the command's
actual own fact and the other field null. Current exact-action/target scope is
rechecked before exact saved replay; method changes never rewrite a committed
reply. A new observation uses a new UUID. Complete sample GETs expose all attempts,
exact named method/verification pins, source lineage, selected_valid_result,
result_status (missing/invalid/disputed/positive/negative), numerator_eligible and
denominator_eligible. Collection/reception are not negative observations.
The internal analytical selector uses valid-positive / valid-tested only and
returns null prevalence when tested is zero. Aggregated dashboard confidence
intervals and monitoring targets belong to B-26, not this input module.

The existing Lab method API adds explicit supports_wolbachia, default false.
Capture and result use actual named, verified, effective LabMethodVersion facts;
no assay procedure or biological threshold is seeded. Retained results always
show their original version, even after later verification withdrawal.

Courier P20 capture configuration comes from optional nullable `sample_capture`
in the existing field bootstrap and sync changes. Its generated
`SampleCaptureSnapshot` schema1 contains owner IDs, stable version/as_of/valid_until,
minimal exact verified method pins, genuine scoped source identities and real own
`{sample_id,event_id,received_at}` reception proofs. Default couriers need no
`lab_method.read` or `sample.read` grant for these limited own capture facts. No
sample result, assay procedure or stock/custody authority is inferred. Origins
reuse the archived catalog. Missing/null snapshots disable capture and replace
cached positives. Method authority changes invalidate the cursor and retain the
local outbox through bootstrap recovery. Source candidates and own reception
proofs refresh on ordinary pulls without invalidating the cursor. Candidate
cutoffs never expire an already downloaded snapshot; the server revalidates
captures on ingest. This adds no command, queue kind or migration.

**[ASSUMPTION]** This closed valid/invalid/disputed and positive/negative schema
requires operational assay-protocol validation before production use.
**[ASSUMPTION]** Once-only defaults grant collection/source correction to Courier
and Admin, sample read/receive/result creation to Entomologist and Admin. They
preserve revoked/custom grants; roles never replace current paired authority.

See [sample sync](sync.md#wolbachia-sample-collection-117--b-21) for collection,
evidence and review. A received sample/result blocks its collection source void;
an active sample blocks upstream Reading/Release void. Correction must preserve
these genuine dependents. Every sample source-void reason needs normalized free
text of at least10 visible and at most1000 stored characters for every code.

## Incident type configuration and biological monitoring (#149 / #154)

Incident-type collection reads preserve `incident.read` and additionally accept
`incident.manage_type` for W64 administration. Configuration-only
`GET /incident-types/owner-options/` pages active named Membership options under
`incident.manage_type`, with terminal eligibility and optional exact membership
lookup. `GET /incident-types/{id}/versions/` pages immutable type-family history;
the path identifies the stable CatalogItem, not an IncidentTypeVersion. Saved
owner display names accompany management projections. Manager-only
`GET /incident-types/unconfigured-items/` pages real catalog items without a policy,
including protected Other; initial configuration PATCH uses revision zero and
requires authored policy values. None of these endpoints grants
incident, account-directory or membership-administration access. Writers recheck
current eligibility, protected Other and `expected_revision` independently.

`GET /lots/{id}/condition-status/` requires current `lot.read` at the default
initial location or explicit `location_id` used by condition history. It returns
lot metadata only with original lot authority or genuine selected-site custody.
It returns one evaluated organization-local daily frame, the lot's exact nullable retained
protocol and two distinct assessed reading slots. Only the exact protocol,
timezone, day and actual location qualify; no paginated absence inference or
nested supply-protocol substitution is valid. Global unresolved condition holds
remain blocking across all lot locations. `blocking_incidents` contains actual
id/code pairs only when current `lot.read` and `incident.read` cover each real
incident pair. Redacted or not-yet-linked holds remain in `blocked_by` without
identity or pending-count disclosure. `can_create_condition` independently checks
the capture action at the actual selected/default location pair; the `/me/` action
union cannot infer that capability. Existing condition capture/history and
incident writers retain their authorization and immutable audit contracts.

## Personnel administration and protected RFC (#100 / B02)

`/users/` is an organization-private Personnel directory linked to shared User
identities through Membership. Detail/action `{id}` is the **User UUID**;
`personnel_id` is the private file UUID and `membership_id` is its organization
membership UUID. The active organization comes from authenticated membership,
using the existing session-cookie/CSRF or pinned DeviceBearer contract.

| Request                           | Required action         |
| --------------------------------- | ----------------------- |
| `GET /users/`, `GET /users/{id}/` | `user.read`             |
| `POST /users/`                    | `user.create`           |
| `PATCH /users/{id}/`              | `user.update`           |
| `POST /users/{id}/deactivate/`    | `user.deactivate`       |
| `POST /users/{id}/reveal-rfc/`    | `user.reveal_rfc`       |
| `GET /users/operational/`         | `user.operational_read` |
| `GET /access-log/`                | `access_log.read`       |

Every action defaults deny and requires one paired grant covering the real center
and applicable quadrant. Foreign references and scoped-out targets are opaque404.
Create takes exactly one of existing same-org `membership_id` or unused `username`,
with `display_name`, `center_id`, optional nullable `quadrant_id`, `work_email`,
`work_phone` and write-only `rfc`. A new username creates an unusable-password User
and a no-profile/default-deny Membership; it cannot attach a foreign shared
identity. Role/scope delegation remains in the membership API. PATCH requires
`expected_revision`, cannot change username/membership and authorizes both old and
new contexts. Attaching an existing membership without a Personnel file requires
an explicit action grant with `all` centers and `all` quadrants. Personnel
mutations also require authority over the membership's whole effective scope;
the supplied work center cannot narrow that scope. Deactivate takes
`{expected_revision}`. Stale CAS returns409
`stale_revision`; organization/account contention returns429
`administration_in_progress` with `Retry-After: 1`.

Admin list filtering is server-side: `center`, `quadrant`, `is_active`, work-field
`search`, and comma-separated `ordering` from `display_name`, `created_at` (minus
for descending), with an ascending id tie. Paging uses `page`/`page_size`; scope
precedes count and paging. Normal reads contain work fields, identity references,
revision, membership activity and `has_rfc`, never the RFC or envelope. The
separate operational response exposes only User UUID, display name, profiles,
center/quadrant, membership activity, work contact, device id/label and training
code/validity/revocation summaries. Training additionally requires current
`training.read` for its real context. It exposes no RFC presence, identity
credentials, evaluation, issuer or evidence details. Regulatory case permissions
grant no personnel-directory access.

Reveal has no request body and returns `{rfc}` with `Cache-Control: no-store`.
External decrypt occurs outside row locks. Fresh account/permission/context and
unchanged revision checks then precede a durable AccessLog commit; only after
commit may plaintext leave the service. It refuses an enclosing transaction and
fails closed on key/ciphertext, permission, revision, storage or commit failure.
Missing key configuration or unavailable/corrupt cryptographic material returns
503 `rfc_key_unavailable`. Logs never contain RFC, envelope, contact content,
request bodies, URLs or caller-supplied origin text.

Protected RFC requests add per-user `ScopedRateThrottle` budgets to the global
API limits: reveal uses `THROTTLE_RFC_REVEAL_RATE` (default `30/hour`) and create
or PATCH bodies containing `rfc` share `THROTTLE_RFC_WRITE_RATE` (default
`10/hour`). Budgets span targets, organizations, sessions and client addresses;
authorized attempts consume them even when subsequent validation or duplicate
checking rejects the write. Writes without `rfc` do not consume the RFC write
budget. Exhaustion returns429 `throttled` with `Retry-After` before the operation
runs.

Every normalized RFC duplicate rejection appends an immutable AccessLog receipt
with result `rfc_rejected`. The rejected RFC, fingerprint and matching file are
never logged. A rejected create retains action/actor/context with a null target
because no Personnel file was created. The field error is `rfc: duplicate` only
when the caller's current `user.reveal_rfc` grant covers the attempted context;
other callers receive `rfc: rejected`.

`/access-log/` is cursor-paged under current scope and returns immutable actor,
private target UUID, action, original center/quadrant, revision, server timestamp,
closed origin and result. Create/update/deactivate/reveal/rotation append receipts.
Deactivation atomically ends only the selected Membership and its scoped device
sessions, withdraws pending final uploads and shares the existing last-admin and
terminal-owner guards. Shared User activity, other-org membership/sessions and
historical FieldEvent authors/status/clocks remain. Login rechecks membership
under the same User lock. No sync family or result-code change is introduced.

RFC uses AES-256-GCM envelope encryption with random data keys/nonces, authenticated
org/personnel context, retained external wrapping KeyId and separate org-keyed
HMAC duplicate identity. Wrapping-key rotation uses the internal CAS service and
retains duplicate identity; the HMAC key must remain stable. External key custody
and IAM are **[ASSUMPTION]** deployment verification. Configuration and rotation
details: [accounts](../backend/accounts/README.md#external-key-configuration).

## Notification inbox and preferences (#150)

The owned `/notifications/` cursor stream, idempotent read/read-all actions and
`/me/notification-preferences/` GET/PATCH contract are documented in
[`notifications.md`](notifications.md). The backend returns registered `code` +
typed `params`, reauthorizes safe object references and enforces required channels.

## Regulatory permits and releases (#116 / B-20)

All routes below use `/api/v1/`. Organization comes from the authenticated
membership/device session. Every object action checks its current permission and
actual center/quadrant pair; missing actions deny, and foreign references are
indistinguishable from absent ones. Web commands retain session-cookie/CSRF checks;
field sync retains pinned bearer-device authentication.

| Method/path                       | Contract                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET/POST permit-types/            | `permit.manage`; creation requires one explicit organization-wide grant. Body: code, name, requirements containing exactly positive finite max_gps_accuracy_m. Immutable type identity is the requirements pin; no threshold is seeded.                                                                                                                                                                                                                                                       |
| GET/POST permits/                 | `permit.manage`. Creation: code, quadrant, type, number, authority, official_document, document_attestation, geometry, valid_from, valid_to. Center derives from the actual quadrant.                                                                                                                                                                                                                                                                                                         |
| GET permits/{id}/                 | `permit.manage`; identity, revision, current version, suspension and coded blocked_by.                                                                                                                                                                                                                                                                                                                                                                                                        |
| POST permits/{id}/versions/       | `permit.manage` and `field.upload` on the pair. Complete version body without code/quadrant, plus expected_revision. Appends history.                                                                                                                                                                                                                                                                                                                                                         |
| POST permits/{id}/suspend/        | `permit.suspend`; reason and expected_revision. Appends permanent suspension, author and server time for this permit identity.                                                                                                                                                                                                                                                                                                                                                                |
| POST permits/{id}/schedule/       | Current `schedule.manage` and `permit.manage` on the pair; courier needs paired sync and bootstrap grants. Takes release_point_id (a release point of the permit quadrant; anything else is 404), courier_id, due_date, expected_revision. 409 release_schedule_blocked outside the permit geometry or validity, release_schedule_conflict for another courier, permit_revision_conflict for a stale revision. Returns task_id, release_point_id, permit_version_id, due_date and courier_id. |
| POST release-devices/bulk/        | `permit.manage` on the quadrant pair. Takes source_lot, quadrant and codes (1 to 500, unique). Creates one device per code in one transaction with the single-create validation; 201 {devices}. A taken code creates none: 409 release_device_code_conflict with `blocked_by[0].params` {codes, count}.                                                                                                                                                                                       |
| GET/POST release-devices/         | Read requires `release.read`; create requires paired `permit.manage`. Body: code, quadrant, source_lot. Returns immutable biological source lot/version and initial active status.                                                                                                                                                                                                                                                                                                            |
| GET release-devices/{id}/         | `release.read`; source lineage and coded blocked_by.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| POST release-devices/{id}/status/ | Paired `permit.manage`; status=active/inactive/retired, reason, expected_revision. Appends an authored status revision; retirement is terminal.                                                                                                                                                                                                                                                                                                                                               |
| GET releases/ and releases/{id}/  | `release.read`; original source UUID, permit/device/lot/training/task pins, physical quantity, GPS, both clocks and safety/stock provenance.                                                                                                                                                                                                                                                                                                                                                  |

Permit/device/release lists use page-number paging, server ordering and
center/quadrant filters. Coded resources support scoped exact `?code=`; types and
permits/devices also expose their declared search/order fields in OpenAPI.
Permit validity is aware `[valid_from, valid_to)`. Reasons and document attestations
normalize to at least ten visible characters and at most 1000 stored characters.
Structural errors use400 fields; state/revision conflicts use409 safe blocked_by;
NOWAIT contention returns429 with Retry-After. No PATCH or DELETE is provided.

`official_document` input is the actor's own verified unbound public upload UUID;
the version retains the actual UploadVerification identity and authored review
attestation. Current `field.upload` is independently required (#343). The upload must
be `application/pdf`, `image/jpeg` or `image/png` (scans); any other type is rejected with 400
`permit.document_type_invalid` on `official_document_id`. One upload backs at most one
permit version: reuse is 409 `permit_document_already_bound` (unique constraint as
backstop). **[ASSUMPTION]** the authorized reviewer attests that this verified document
is an official signed/reviewed permit and that its polygon matches it. **[DECISION #343]**
PDF, JPEG and PNG are all accepted (real PDF support in `uploads`: #350). The verifier does not authenticate a digital
signature. Release `provenance` exposes regulatory ids only (permit version, type,
document, lot version, schedule task, transit policy/mode, quantity), never courier,
certification, reviewer, assignment or receipt ids. Retained
verification grants no attachment download or reparenting capability. Risk colors
and courier-drawn polygons never grant regulatory authority.

Release tasks are explicitly created through the permit action and bind the real
permit version, sampling point, local due date and courier ownership. The general
planner still derives only place/check tasks from risk/work history. An active
release device, a risk label or a downloaded permit does not authorize a release.
Device reads expose the latest status and revision; status CAS preserves the
original equipment/lot identity. Inactive or retired equipment blocks ingestion
and later acceptance. Task, permit-version binding and capture-time owner must
already exist at device_time; current ownership must still match. Capture training
uses only requirements, training and certification facts recorded by device_time,
then independently checks current qualification. Later backdated facts cannot
create capture authority. Review retains the exact original task/binding/owner pins.
The existing assignments producer advances3 to4 to include action=release and its
real completion state; the permits producer advances to2 for #139. Root2/history7/supplies1
remain unchanged. Older cursors require bootstrap recovery at the producer boundary.

`release.record` rechecks capture-time and current permit validity/official zone,
training, explicit task ownership, GPS quality, verified evidence and genuine
courier lot custody. Invalid safety cannot be supervisor-approved. The existing
manual_evidence_review transit policy can retain a source for authorized review;
that acknowledgement preserves the exact original receipt/policy/evidence and
revalidates every mandatory gate before one Release and its canonical stock debit.
New in_review sources have no operational effects. See
[the sync contract](sync.md#revalidated-releases-116--b-20) for result codes.

Suspension publishes a scoped permits feed upsert in the same transaction and
retains recipient-specific PermitSuspensionNotice facts for eligible courier/
coordinator memberships. Their delivery_unavailable status records absent external
transport, not a delivered notification. Source and effect/receipt history remain
separate; physical consumption is retained when a void is refused.

### Own release capture download (#139)

Permits2 adds required nullable `capture: ReleaseCaptureBundle` to the existing
bootstrap/permit contract. Current paired `field.bootstrap` AND `field_event.sync`
authorize only this narrow own prerequisite snapshot; administrative/read grants
are unchanged. A base permit delta carries `capture:null`, never another user's
snapshot. Root2, assignments4, supplies1, history7 and `release.record` schema1 remain.

`ReleaseCaptureBundle` contains observed `as_of`, stable `version`, `devices` and
`tasks`. Devices retain UUID/code/status/revision/created_at and biological source
lot/version IDs. Each task retains its actual UUID/point, permit/PermitVersion,
courier/due date/owner revision/completion and task/binding/owner creation clocks.
Only current owned, genuine explicit release bindings appear.

Device custody rows retain genuine own receipt-line/source/assignment/date/shift,
unit/piece identities, `received_at`, exact decimal `available_quantity`, original
and current lot version/expiry, transit policy ID/mode/proof_roles,
`requires_evidence` and coded `blocked_by`. Availability is the nonnegative minimum
of actual remaining receipt and the canonical assignment ledger balance.
`accounted_release_event_ids` UUID list proves only real same-courier release
debits on this receipt line; a digest change alone never discharges reservations.
Original/current transit safety uses B20's existing evaluator. Receipt UUID order
matches B20 selection; the phone must additionally match its exact shift or the
null-shift assignment's local day. An unsafe first sufficient candidate is not
skipped. No packaging conversion, planned stock, missing safety default or Location
condition reading is inferred.

The release dependency digest participates in existing `scope_revision`; changed
equipment, ownership, lot/safety/policy or custody invalidates old cursors and
requires full bootstrap. `as_of` alone changes neither `capture.version` nor the
semantic bootstrap ETag. Downloads are cached observations, never server acceptance
or permanent release authorization. Upload, ingestion and source-bound review keep
their independent existing authorization/revalidation.

## Training eligibility and private evaluations (#101)

B03 adds `/trainings/`, `/trainings/{id}/versions/`, `/training-requirements/`,
`/training-requirements/{action}/versions/`, `/users/{id}/trainings/` and its
`/{certification_id}/revoke/` command. Training/rubric identity/version writes
require explicit organization-wide training.manage. Personal facts and requirements
use their real center/applicable-quadrant pair. Versions explicitly configure
positive validity and enabled action keys; certifications pin verified image
evidence, issuer/reference/attestation and aware `[valid_from,valid_to)`.
Backdated facts retain recorded_at and cannot prove an earlier publication.
An accepted future TrainingVersion cannot qualify before its effective_from.

`/evaluation-rubrics/` and `/{id}/versions/` publish exact immutable rubrics.
`POST /evaluations/` records full observation objects, with null for missing
sections/checks. Technical defaults20/50/30 and pass>=80 use Decimal/unrounded
comparison; missing answers mean incomplete, and a critical failure cannot pass.
No scientific checklist/validity is seeded. Private evaluation.read remains
independent of evaluation.create. Every write takes command_id/expected_revision;
exact retry reauthorizes saved subjects and returns its original receipt before
fresh CAS/state, while changed target/body conflicts. Evaluation `/revisions/`
takes a complete successor observation plus expected_completion_sequence and
canonical reason_code/reason; `/void/` uses the same frames/reason. Keep the original
rubric/person/context and observations. Reasons normalize to ten visible minimum
and1000 stored maximum. Server completion sequence, not observed_at, orders results.
Incomplete neither increments nor resets; completed pass resets; low/critical_failure
is adverse. The2->3 transition retains one episode cause without fourth-result
duplication or fictional delivered recall.
Unknown critical response keys return 400 validation_error with
fields.critical_responses code unknown_check. Invalid calendar instants return
the field's invalid code; valid instants without a zone return naive_datetime.
Revision/void reconciles the resulting effective episode: removing an intervening
pass can discover the actual third adverse completion, with its original author
and a truthful current cause/publication time.

`GET /evaluation-notice-policy/` and `POST /evaluation-notice-policy/versions/`
use a real context/explicit active recipient_membership_id. Current training.manage
AND evaluation.read must each cover the whole actual vector in one contributing
pair. Optional bounded unique reroute_cause_ids atomically redirects only current
pending causes with proven nonpublication. Recheck the actual episode even before
deferred reassessment; superseded/published/ambiguous causes conflict and roll back
policy+routes. Ordinary policy edits never redirect history. Missing/revoked HR
routing remains unavailable; expiry uses the active subject/actual valid_to.
Owned durable causes/intents/attempts are not delivery or Incident records.
Publication/reroute uses the captured contexts plus the entire current episode's
actual contexts. A fourth adverse result adds facts and scope without another
trigger; an incomplete retained policy vector remains recipient_unconfigured
with no attached intent. Each publication frame records status, facts, policies,
recipient_membership_id and that complete context vector.

`GET /users/{id}/trainings/` returns operational training.read summaries; proof
requires training.manage. Its `/{certification_id}/revocations/` pages immutable
private history, with wrong subject/certificate opaque404. `GET /evaluations/{id}/attempts/`
pages original/successor observations under current evaluation.read, including
corrected/voided cases. Current evaluations include the actual void receipt/reason/
author. Whole context scope precedes filter/count/page. No directory, private
evaluation or proof-byte authority follows from training.read.
Evaluation lists accept center/quadrant, subject and include_voided. Certification
lists accept center/quadrant, training_version and proof; requirement and notice
policy lists accept center/quadrant. Known filters from another route return a
typed unsupported_filter400 and are absent from that route's OpenAPI parameters.

#334 adds three private evaluation.read frames; none takes a lock, so none can answer 429.
`GET /evaluations/{id}/` returns the evaluation parent (current attempt, void) with
its pinned original `rubric_version` content (id, version, weights, pass_threshold,
critical_checks, rubric code/name), independent of any list page or later rubric
version. `GET /evaluations/{id}/correction-frame/` additionally needs evaluation.create
over the same original context and returns `expected_revision`,
`expected_completion_sequence` (subject-global, so it may exceed every visible row and
reveals only that completion state changed somewhere; 0 when none exists) and
`is_voided` for `/revisions/` and `/void/`. That value is a CAS token: it grows on every
change of the subject's completion state, i.e. a new completion, a void of a completed
attempt and a revision of a completed attempt to incomplete, in any context. The commands
conflict (`stale_completion_sequence`) on any other value. Foreign and unknown ids and
a missing evaluation.create grant over the context are `404`; no evaluation.create
anywhere, or an operational training.read holder, gets `403`.
`GET /users/{subject_id}/evaluation-notices/` pages the subject's third-adverse causes
under evaluation.read and accepts only `page` and `page_size`: any other parameter,
`ordering` included, is a `400 unsupported_filter`. A row exists only when ONE grant covers
the contexts of every fact it projects (cause, trigger, every policy version any retained
route or intent pinned, latest observation; a
`superseded` outcome also inherits the contexts of every completion since the episode
began, because the superseding fact is not retained), and it is
absent from `count` otherwise. `is_current`/`adverse_count` are non-null only on the
current cause and only when that grant also covers every completion of the current
episode; otherwise null, so an adverse or pass result in an unseen context is not
observable. Rows pin the trigger completion (sequence, attempt, evaluation,
rubric_version, context), routing (`route_revision`, `policy_version_ids`),
`has_intent` and the latest observed `outcome`: `pending` (no observation yet),
`recipient_unconfigured`, `recipient_unavailable`, `delivery_unavailable` (absent
transport) or `superseded`. `is_published` is true only for a latest publication
proven delivered; none exists today. No recipient identity is exposed. Certificate-expiry
causes are not part of this projection (W51 needs only the three-low-results notice; #413).

`GET /users/{id}/eligibility/?action=&center=&quadrant=&at=` is factual qualification
under current training.read. Retrospective/future queries never mint capture proof
or release permission. Genuine self DeviceBearer bootstrap/changes can publish
typed eligibility after current field.bootstrap AND field_event.sync on its real
pair and prepared account/Org/courier arbitration. Minimal version pins, coded
blockers, validity boundaries and opaque assessment receipts expose no scores/HR/
evidence. Cookie/forced/unbound and no-pull/final uploads mint no receipts. Semantic
expiry refreshes actual projection/feed and earliest next_change_at before304,
without request-clock/token-only hash churn. Historical pair UUIDs are scalar;
token pruning and Session.user dissociation do not erase business provenance.

Certification is one additional concrete B04 parent. Stage/PUT/finalize unbound
verified bytes outside locks, then consume the exact owned declaration with current
training.manage+field.upload for its actual context, committing Certification/
attachment/command atomically. Current training.manage independently authorizes
download before/after unlocked I/O. Existing parents, CSRF, authentication, error
envelopes and government clamps remain authoritative.

## Reported incident workspace reads (#304)

The single `incidents/` facade still defaults to fleet; only explicit
`kind=reported` selects reported list filtering/order. New collection fields are
`assigned_to_me`, `overdue`, `escalated` (lowercase true/false only), `type` (stable
CatalogItem UUID; existing type_id remains an immutable version UUID) and `origin`
(field_event/direct_report/review_decision/inventory_condition/lab_reception/unknown).
Membership identity and one server query time drive audience/deadline predicates.
Overdue=open with nonnull deadline<=now; escalated=open stage>0 independently of
latest comment or null terminal deadline. False complements each predicate;
filters intersect. Origin is one coherent persisted creation-proof classifier
shared by filtering/count/projection before pagination; unsupported/conflicting
proof is unknown and later marker adoption never rewrites creation cause.

Reported ordering strictly accepts comma-separated code,created_at,deadline,severity,
optional minus, always preceded by critical rank and followed by id. Severity is
enum order rather than lexical; default deadline asc/null last,created_at,id.
The existing page count is authoritative for those same scope/predicates; independent
count requests are not an atomic multi-counter snapshot. Detail/actions ignore
collection predicates. Fleet's old order/facets/296 clearance remain exact, and
reported continues ignoring unsupported motorcycle input, even malformed values.

Reported snapshots add stage, nullable owner_display and event author_display,
exact archived type_snapshot, origin, linked_record, blockers, evidence,
action_permissions and nullable action_prerequisites. A closed linked_record has
kind/available/id/code/is_voided; unavailable references redact identity/code/void
state, not the readable incident. No web href or human code is invented. Evidence
retains the public audit UUID and nullable is_verified/verified_at/content_type/
size_bytes plus current is_readable from the REAL immutable bound parent. This
metadata reads no blobs and grants no bytes, uploads, reparenting or command
evidence admission. All six parent ACLs remain authoritative, including exact
Lab-rejection read OR void, full review and transfer vectors. New private fields
fail closed without current incident.read for the case pair; create-only callers
retain the old write contract without gaining private read projections.

Action booleans use existing comment/create, reassign/change_severity and close/void
codes on their whole current pair. Separate prerequisites expose state/dependents,
protected severity, immutable close minimum and current field.upload capability;
they never replace the writer's current CAS, policy or exact evidence checks.

New GET `incidents/context-options/` requires action=read|create, optional center
UUID/search/page/page_size, and returns named authorized center/quadrant pairs,
including explicit null-quadrant center-only options. GET
`incidents/{id}/owner-options/` requires incident.read plus incident.reassign for
that case pair, accepts search/page/page_size, and returns membership_id + label.
No center.read/role.read/global-directory grant is added. Complete current scope,
activity/government and terminal eligibility precede search/count/page; writes
revalidate. Unknown/foreign/out-of-scope selected targets are opaque404; malformed
known parameters/unsupported ordering are typed400. Other default-denied metadata
and authentication behavior remain unchanged.

Existing GET incident-types gains opt-in reportable=true: latest family version
AND parent item must be active; false/omission keeps existing visibility. Old
version is_active meaning, submitted active pins, archived close policy and all
type-management/incident writer bodies are unchanged. No summary endpoint, new
model/job/permission, Lab writer, upload parent or history producer is introduced.

## Exact movement lot-code filtering (#292)

Existing `GET /api/v1/locations/{id}/movements/` accepts optional `lot_code`, an
exact human code validated through public CodeQuerySerializer: trim surrounding
whitespace, maximum 50 characters, nonblank and no NUL. Invalid values return
`400 validation_error` with `fields.lot_code`; generic code grammar is unchanged.
Repeated input uses its last value. A UUID-looking value under `lot_code` remains
a code; the existing `lot` field remains a UUID. There is no substring, case-fold,
wildcard, comma-list or code-to-UUID resolver behavior.

Current parent location authorization precedes reference disclosure. The code,
like an existing lot UUID reference, must have a historical leg visible through
current same-tenant paired `location.read` and `lot.read` scope. Unknown, foreign
and wholly hidden references share safe 404. A reference readable at another
authorized location may yield an empty page here. `lot` and `lot_code`, when both
declared, intersect with AND after their existing reference checks; contradictory
readable values yield an empty page. No original-admission/current-lot lookup or
positive-balance requirement is added.

All predicates apply to the requested location's permitted historical queryset
before count/order/page. Existing supply/operation/piece/unit/time filters,
default ordering, stable ties, pagination and Movement response remain exact.
This filter works after B's stock reaches zero without granting current B lot
metadata or private A/C transfer details. Transfer redaction still requires its
whole vector. No stock, lot list/detail, condition or PATCH parameter is added;
absent `lot_code` preserves existing behavior. The optional detail
`custody_location` UUID query delivered by #106 remains separate.

## Private evidence (#102)

POST /api/v1/field/uploads/ accepts {content_type,size_bytes,sha256}, with optional
client_id (immutable offline evidence UUID) and context {kind: field_event or
motorcycle_fault,id}. The three-field API stages private UNBOUND bytes and confers
no resource access. Known field-event context requires client_id and the exact
declared UUID/author/device. The response is 201
{upload_id,url,method:PUT,headers,expires_at}. url is a relative local API endpoint,
not a public storage URL. Authentication remains required on PUT. Upload-Lease is
a signed, latest-revision ticket valid for 15 minutes; send it and the returned
Content-Type with raw bytes to PUT /field/uploads/{id}/content/ (204).

POST /field/uploads/{id}/renew/ returns 200 {id,state,verified_at} plus the new
authorization fields, retaining upload_id. POST /field/uploads/{id}/finalize/
accepts optional context and returns 200 {id,state,verified_at}; repeated success
returns the same immutable verification fact. States derive from facts:
authorized, received, verified. A received source may finalize after lease expiry.
GET /attachments/{id}/download/ uses that same public upload UUID, requires a
verified single authorized parent binding, rechecks CURRENT parent read/history
scope before/after unlocked file I/O, and returns sanitized bytes with
Cache-Control: private, no-store and X-Content-Type-Options: nosniff. No raw key,
source bytes or durable download capability is exposed. Voided history remains
available under its real parent read policy; revoked/out-of-scope access does not.

Action field.upload is required for authorize/renew/PUT/finalize, plus fresh owner
and device identity. Binding applies current parent action AND center AND applicable
quadrant without combining profile grants. Current parent read authority governs
download, including readers without field.upload. Foreign/unknown references are
404 before the Upload arbiter. Cookie/CSRF and pinned bearer policies are unchanged.
Seeded admin/supervisor/courier receive field.upload once; custom/revoked grants
stay unchanged. These byte endpoints do not accept revoked final-sync entitlement;
retain local files and reauthenticate/re-authorize without recapture (#246).

JPEG/PNG only, <=10 MiB original/sanitized bytes, <=25 MP and one frame. Actual
size/type/original SHA-256 are verified before Pillow metadata removal. Original
and sanitized hashes remain separate. 400 validation_error fields.file codes:
upload_incomplete, upload_too_large (max_bytes), upload_hash_mismatch,
upload_type_mismatch, upload_invalid_image, upload_pixel_limit (max),
upload_animation_not_supported, upload_sanitized_too_large (max_bytes).
Metadata serializer fields use existing required/invalid/invalid_choice/min_value/
max_value codes. 409 codes with safe blocked_by code entries:
upload_identity_conflict, upload_already_bound, upload_lease_invalid,
upload_lease_expired, upload_incomplete. 429 upload_in_progress carries Retry-After:1;
503 upload_storage_unavailable preserves retryability. Fleet adds HTTP-only 409
motorcycle_evidence_not_ready using its existing safe blocked_by shape.

clear_fault now checks verification/binding to its exact fault before effects.
Ovitrap lifecycle and archived requires_photo checks use existing
ovitrap_evidence_required in_review. Check accepts optional evidence_ids default [].
Post-_store linkage preserves pending references independently of effects; finalize
never accepts review or rewrites original status/payload. #113 remains separate.
No new sync result/i18n code. Full lock/race rule and current callers:
../backend/uploads/README.md; mobile transport/check serialization is #246.

## Configuration table queries (#224)

These admin lists use page-number paging. Organization and parent authorization
precede search, filters, ordering and pagination. `search` uses DRF's
case-insensitive partial matching: terms must all match, each in any documented
search field; quoted phrases stay together. Blank search leaves the list unchanged;
NUL is a `400 validation_error` on `fields.search`.

`ordering` accepts comma-separated fields from the exact allowlist below, each
optionally prefixed with `-` for descending. Blank or unsupported terms return
`400 validation_error` on `fields.ordering`; mixed valid/invalid terms are rejected
together. Every ordering appends `id` ascending to resolve ties. PostgreSQL's native
null ordering applies (null last ascending, first descending). Search and ordering
on these lists do not filter detail lookups or mutation actions.

| List under `/api/v1/`             | Search fields                                                                                                     | Facets                                                                                                  | Ordering fields                                                                     | Default ordering                 |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------- |
| `rule-parameters/`                | `key`                                                                                                             | `unit` (model enum), `value_type=integer\|decimal`                                                      | `key`, `unit`, `value_type`, `effective_from` (current projected version, nullable) | `key,id`                         |
| `rule-parameters/{key}/versions/` | `reason`                                                                                                          | Existing `include_voided=true\|false` (default false); `status=scheduled\|in_force\|superseded\|voided` | `effective_from`, `created_at`, `value`                                             | `-effective_from,-created_at,id` |
| `catalogs/`                       | `slug`, `label_es`, `label_en`                                                                                    | None                                                                                                    | `slug`, `label_es`, `label_en`                                                      | `slug,id`                        |
| `catalogs/{slug}/items/`          | `code`, `label_es`, `label_en`                                                                                    | `is_active=true\|false` (omitted: both)                                                                 | `code`, `label_es`, `label_en`, `sort`, `created_at`, `usage_count`                 | `is_other,sort,code,id`          |
| `devices/`                        | `label`, `serial`, `app_version`, `last_user.username` from a same-organization membership (active or historical) | Existing `is_revoked`, `user` (any historical device session)                                           | `label`, `serial`, `app_version`, `last_seen_at`, `created_at`                      | `-created_at,id`                 |

`unit` values are `m`, `km_h`, `s`, `min`, `day`, `week`, `count`, `km_l`.
New choice facets reject blank/unsupported values; `is_active` accepts exactly
lowercase `true` or `false`. Rule history status never expands void visibility:
`status=voided` requires `include_voided=true` to return rows. Item availability is
independent of historical reference counts; filtering never changes catalog
revisions. Items always prepend `is_other` ascending, even for requested descending
orders, so protected Other stays last among matches. A search may omit Other.
Reorder still requires the complete active non-Other id set and the catalog version,
regardless of list query parameters. Field catalog/rules snapshots and their ETags
keep their existing contracts and do not acquire these table filters.

The existing geography identity lists retain their code search/ordering. Their
`quadrants/{id}/versions/`, `blocks/{id}/versions/` and
`sampling-points/{id}/versions/` actions now support the following independent
history query parameters after resolving the authorized parent:

| History          | Filters                                                                                                                                              | `ordering` (one field, optional `-`)                                  | Default        |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------- |
| Quadrant / block | `revision` (positive integer), `created_by` (UUID), `effective_from_from` (inclusive ISO datetime), `effective_from_before` (exclusive ISO datetime) | `revision`, `effective_from`, `created_at`, `created_by`              | `-revision,id` |
| Sampling point   | `version` (positive integer), `created_by`, the same datetime bounds, `is_retired=true\|false`                                                       | `version`, `effective_from`, `created_at`, `created_by`, `is_retired` | `-version,id`  |

Both history styles append `id` ascending for ties and paginate after filtering.
An end bound at/before a start bound returns `400` with
`fields.effective_from_before` code `invalid_range`. Invalid UUIDs, dates, positive
integers, booleans and ordering choices use the existing coded validation envelope.
An unmatched author returns an empty history; an unknown or inaccessible parent
returns `404` before any history query. These immutable geography versions have no
void flag or free-text search field; geometry/location are not searched. Their
OpenAPI parameters describe history fields, without the identity-list filters.

Verified primitives: [DRF search and ordering filters](https://www.django-rest-framework.org/api-guide/filtering/)
and [Django queryset ordering](https://docs.djangoproject.com/en/5.2/ref/models/querysets/#order-by).

## Shift and release codes

`Shift.code` (`JOR-0128`) and `Release.code` (`LIB-0042`) are read-only, sequential per organization and kind (4 digits, growing past 9999). They are allocated when the record is stored, by `organizations.codes.allocate_code`: a `CodeCounter` row per (organization, kind) locked with `FOR UPDATE NOWAIT` and held until the transaction ends, so numbers are gapless, a rolled back or replayed event consumes none, and a busy counter is the same retryable `429 sync_in_progress` as any other sync lock (leaf lock: taken after every other lock of the writer). `GET /shifts/` and `GET /releases/` accept `?code=`; `GET /shifts/{id}/` and `GET /releases/{id}/` keep working with the id (old links). Existing rows were numbered by creation time in the migrations `shifts.0005_readable_codes` and `releases.0007_readable_codes`.

## Bag labels (#372)

Pre-printed bag stickers, mirroring the ovitrap label pool. `BagLabel` is org-scoped and insert-only: `id` (the UUID the QR carries, `wbf:1:bag:<id>`), `code` (`B-0001`, sequential per organization from the `bag_label` `CodeCounter`; existing bag codes such as `B-MER-001` or `B-2026W45-0846` never match `B-` plus only digits, and minting skips any code an existing bag already carries), `created_at`.

| Endpoint                                     | Permission                                  | Response                                                                                                                 |
| -------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/v1/bag-labels/` `{count: 1..200}` | `lot.create` (same grant as ovitrap labels) | `201 {labels: [{id, code, created_at}]}`; bad count `400`                                                                |
| `GET /api/v1/bag-labels/unused/`             | `lot.create`                                | `{labels: [...]}`, oldest first, max 5000, for reprinting                                                                |
| `GET /api/v1/field/bag-labels/`              | `field.bootstrap`                           | same shape: the unused pool of the courier's organization that the phone keeps to resolve a scan or a typed code offline |

A label is unused while no `Bag` points to it. Another organization's labels are never listed or accepted. The API returns codes and ids only, never text for the user.

`ovitrap.check` keeps `bag_code` and adds the optional `bag_label_id` (UUID, only with a `bag_code`). Binding rules and result codes (`ovitrap_bag_label_unknown`, `ovitrap_bag_label_mismatch`, `ovitrap_bag_label_used`): `docs/sync.md` (Ovitrap placement/check) and `backend/ovitraps/README.md`. `Bag.label` is a nullable unique link; bags without label stay valid.

`ovitrap.place` and `ovitrap.check` add the optional `early_reason_code` (catalog `early-capture-reason`) and `early_reason_note` (#391, schema 1). The server derives an early capture from the schedule and answers `in_review` `capture_before_due` with `params {due_date, reason_code}`; clients translate a null `reason_code` as "Sin motivo". Review items already expose `code` + `params`, so the OpenAPI schema is unchanged. Rules: `docs/sync.md` (Ovitrap placement/check) and ADR 200.

## QR label PDFs (#121, B-25 partial delivery)

`GET /{lots|ovitraps|bags|release-devices|wolbachia-samples}/{id}/labels/`
returns real PDF bytes. Query: `format=pdf`, `quantity=1..200` (default 1),
`paper=label|letter` (default label). PDF content negotiation is registered;
validation/permission errors remain coded JSON envelopes. Unknown formats return
coded 400/406 responses. The organization comes from the current membership.

| Resource            | Required current read action | Required current label action | Label size (mm) |
| ------------------- | ---------------------------- | ----------------------------- | --------------- |
| `lots`              | `lot.read`                   | `lot.label`                   | 100 x 60        |
| `ovitraps`          | `ovitrap.read`               | `ovitrap.label`               | 90 x 50         |
| `bags`              | `reading.read`               | `bag.label`                   | 100 x 150       |
| `release-devices`   | `release.read`               | `release_device.label`        | 50 x 30         |
| `wolbachia-samples` | `sample.read`                | `sample.label`                | 50 x 25         |

Each action independently covers both applicable scope dimensions under a whole
grant. Samples also require the genuine source context; unrelated grants cannot
combine their axes. Missing actions deny; foreign/unknown/out-of-scope identities
are indistinguishable 404s. New label actions are seeded only to admin and never
restore a previously revoked grant. Existing ovitrap minting stays independent.

The ovitrap `{id}` is its physical `client_uuid`, consistent with its detail
route. Other routes use their existing domain UUID. QR bytes retain the canonical
ASCII `wbf:1:<kind>:<UUID>` grammar and contain no personal data, coordinates or
credentials. Human codes print separately below the QR. The organization name,
sanitized stored PNG and configured phone supply branding. Bag labels contain
only actual paddle presence and nullable Yes/No egg observations, never a field
egg count or collector identity. Missing values are not fabricated. Minimum font
size is 7 pt. Only the identity (QR and human code) is mandatory: organization name,
phone, logo and notices are cut with an ellipsis or omitted when they do not fit, and a glyph
the embedded font lacks is replaced by `?`, never rejected. An identity that cannot fit its
fixed label size returns `409 label_identity_too_large` with `blocked_by`; a human code with
a glyph the embedded font cannot draw returns `409 label_identity_unsupported_glyph` with
`blocked_by` (identity text is never replaced). A phone is printed whole or omitted, never
truncated, and outranks the organization name. Label requests
share the scoped throttle `labels` (`THROTTLE_LABELS_RATE`, default `30/min` per user).

`paper=label` produces one actual-size label per page; `letter` uses a grid on
US Letter pages. Every successful PDF generation appends an immutable
`LabelPrintReceipt` containing resource UUID/kind/human code, `w19-v1` template,
dimensions, paper, quantity, author/time and PDF SHA-256. It records generated
bytes, not printer completion. Reprinting rechecks current authority after
rendering. Failed or unauthorized generation creates no receipt.

`GET /{resource}/{id}/label-prints/` returns standard page-number receipt history,
newest first, under the same current read and label actions. Historical receipts
never grant reprint authority. PDFs and history use `Cache-Control: private,
no-store`; PDFs are immediate responses, with no retained artifact, public URL
or download token. No Celery job or expiry lifecycle applies to this slice.
General exports, private async artifacts and regulatory report revisions remain
in #121; see [audit and remaining criteria](reports-exports-labels.md).

## Label lifecycle, scan put-away and count by location (#454)

**Label state** is derived (never stored) from `LabelPrintReceipt` and `LabelApplication`:
`unlabeled` (no receipt), `printed` (one receipt, no confirming scan), `reprinted` (the latest of
several receipts, no confirming scan), `applied` (the latest receipt has its confirming scan).
`GET /lots/` rows carry `label_state` (null in create/update responses) and the list accepts
`?label_state=` with one state or a comma list (`unlabeled,printed,reprinted` is the "Por
etiquetar" queue; its `count` is the stage figure). An unknown state is `400 validation_error`
with `params {allowed}`. Only lots list with label state in this slice; locations have no server
label route yet, and the other four kinds have the same selector (`reporting.label_state`) ready.

**Reprint reason.** `GET /{resource}/{id}/labels/` accepts `reason` (an active item code of the
catalog `label-reprint-reason`, seeded `damaged`, `illegible`, `lost` and `other`) and
`reason_text`. When a receipt already exists for the record, a missing reason is
`400 label_reprint_reason_required`; an unknown or inactive code is `400 validation_error`
(`reason: label_reprint_reason_unknown`); `other` requires `reason_text` (same visible-character
rules as a void reason). Receipts expose `reason` (null on a first print) and `reason_text`.

**Confirm a label.** `POST /labels/applications/` `{client_uuid, code, device_time}`; `code` is the
scanned QR payload (`wbf:1:<kind>:<uuid>`). It needs the resolved record's read and label actions.
`201` creates the immutable `LabelApplication` for the latest receipt; the first scan after a print
is the only one that counts, so a repeated scan (same or another `client_uuid`) answers `200` with
the first application. `409 label_not_printed` when no receipt exists; `404` for an unknown, foreign
or out-of-scope record; a malformed payload is `400 validation_error` (`code: invalid_qr`); reusing
a `client_uuid` for another record is `409 client_uuid_conflict`. Throttle scope `inventory_scan`
(`THROTTLE_INVENTORY_SCAN_RATE`, default `240/min`).

**Scan put-away.** `POST /inventory/putaway/` `{client_uuid, location_code, unit_codes[1..200]}`
(permission `stock.putaway`, granted to the warehouse profile and admin). Codes are lot QR payloads
or piece codes. Response `{client_uuid, results: [{code, status, reason, params}]}` with `status`
`moved`, `already_there` (no movement) or `rejected` (`reason`: `putaway_unknown_code`,
`putaway_no_stock`, `putaway_ambiguous_origin`, `putaway_stock_reserved`,
`putaway_action_not_granted`, or the lot/storage blocker code such as `lot_expired`,
`storage_safety_not_configured`, `transfer_storage_unavailable`). A moved unit is debited at its
origin and credited at the location in one `StockOperation` of kind `location_putaway`. `201` when
recorded, `200` on a replay of the same `client_uuid` (stored results); a changed body under the same
`client_uuid` is `409 client_uuid_conflict`. Unknown or foreign `location_code` is `404`; a busy
inventory arbiter is `429` with `Retry-After` (retry the same request).

**Count by location.** `POST /inventory/location-counts/` `{client_uuid, location_code,
scanned_codes[1..200], preview?}` (permission `stock.count`). Response `{id?, is_closed, expected,
found, missing, unexpected, unrecognized, ignored, difference_count?}`; units are `{lot_id,
lot_code, piece_id, piece_code, quantity, unit}`. With `preview: true` nothing is recorded (`200`).
Closing records a `LocationCount` and one `LocationCountDifference` per `missing`, `unexpected` and
`unrecognized` unit (`201`; replay `200`). A lot QR of a piece-identity lot is `ignored` (scan the
pieces). No stock changes: the difference awaits a later authored correction. Same locking, `404`,
`409` and `429` rules as put-away.

## Shared conventions

| Topic                                          | Convention                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base path                                      | `/api/v1/`. Field-only endpoints under `/api/v1/field/` (sync, catalog snapshot, rules snapshot, uploads).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Naming                                         | Plural kebab-case English nouns; actions as `POST /<resource>/{id}/<verb>/`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Organization                                   | Resolved from the authenticated user's membership. Any `organization_id` in the body is ignored. Objects of another org → `404`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Multi-org users                                | Active org chosen with header `X-Organization: <slug>`; required only if the user has more than one active membership (else `400 organization_header_required`). A slug that is not one of the user's active memberships is always `403 no_active_membership`, even for users with one membership. Active = membership and organization both `is_active`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| No delete                                      | No `DELETE` on business data. `POST …/void/` with `{reason_code, reason?}`; responses carry `voided_at`, `voided_by`, `void_reason_code`, `void_reason`; lists exclude voided unless `?include_voided=true`. `PUT`/`PATCH` on a voided record → `409 already_voided`. Mobile uses a void event in the sync batch with the same semantics.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Void reason (#32, #80)                         | Every void path resolves `reason_code` in the target organization's open `void-reason` catalog (one query). A missing or blank code is `required` on `reason_code`; unknown, foreign, missing-catalog or inactive choices return `void_reason_code_unknown` on that field. `other` requires nonblank `reason` (`void_reason_required_for_other` otherwise); the existing visible-character minimum (`VOID_REASON_MIN_LENGTH`, default 10) applies only to Other. Other codes allow an optional note, including an empty one, without a minimum. All nonblank notes are normalized (NFC, CRLF as LF), trimmed, checked for control/bidi characters and limited to 1000 characters. Invisible characters and fillers do not count toward the Other minimum (see `core/void_reason.py`). Text errors remain `void_reason_too_short` with `{min_length}`, `void_reason_invalid_characters`, and `max_length` with `{max_length}`. HTTP errors are `400 validation_error` with `fields.<field>: [{code, params}]`, never user text; validation precedes state checks. Both code and text are stored; old voids are backfilled as `other` with their original text. `GET /me/` still returns `limits: {void_reason_min_length, void_reason_max_length}`. In sync, unknown/foreign codes are rejected with `void_reason_code_unknown`; text errors use `invalid_payload` with `params.fields` and, when applicable, `params.field_params`. A code deactivated since the phone's snapshot lands `in_review` as `void_reason_code_deactivated`, with the target intact until supervisor acceptance (#22). Other void answers remain `409 already_voided`, state conflicts, `403` and `404`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Blocked actions                                | `409` + `{ "blocked_by": [{ "reason", "unblocked_by_role", "link" }] }`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Errors                                         | Every 4xx/5xx body: `{ "code": "<machine_code>", "detail": "<English, for logs>", "fields": { "<field>": [{ "code": "<machine_code>", "params": {} }] } }`. `fields` only on `400`. Clients show text from `packages/i18n` by `code`; `detail` is never shown to users. `409` blocked actions add `blocked_by` (see above).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| OpenAPI contract                               | `packages/api-client/openapi.yaml` is the committed export (dev settings, `--validate --fail-on-warn`). The `ErrorEnvelope` component (`code`, `detail`, optional `fields` and `blocked_by`) is the `default` response of every operation, so clients type every non-2xx body as the envelope. Page-number lists declare `Paginated<Name>List` with `count`; cursor lists declare the same name without `count` (give a cursor list its own serializer class so the component names do not collide). Any API change in a PR also commits the output of `npm run api:generate`. A change that breaks existing clients (removed or renamed path, field or parameter, a field that becomes required, a narrower type) is marked in the PR template checkbox "API breaking change".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Paging                                         | Page number (`?page=&page_size=`, response `{count, next, previous, results}`) for admin tables. Cursor (`?cursor=`, response `{next, previous, results}`) for large or streaming lists: sync changes, access log, notifications, field events. Each endpoint declares one style in OpenAPI.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Objects by code                                | Human codes (OV-010, B-4471, C-07, I-0236) resolvable via `?code=` on the list endpoint (returns 0 or 1 result). Detail routes use ids. Implemented by `core.filters.CodeLookupFilter`: a viewset opts in with `code_lookup_field = "code"`; exact match (case-sensitive) after trimming surrounding whitespace, only on the `list` action, scoped to the active organization like any list; a repeated `?code=` uses the last value; a blank value, one longer than 50 characters or one with NUL characters is `400 validation_error` with `fields.code` (`blank`, `max_length`, `null_characters_not_allowed`). The filter is registered in `DEFAULT_FILTER_BACKENDS`; a viewset that sets its own `filter_backends` must keep it. The "0 or 1 result" guarantee requires `UniqueConstraint(organization, code)` on the model (the code is unique per organization, not globally). Documented per operation in OpenAPI.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Exports                                        | `GET …/export/?format=csv                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | pdf`, server-side, logged in access log; personal data blank without transfer authorization. **Open point (found in #29, for the first backend `/export/`issue; not decided here):**`format`is also DRF's default`URL_FORMAT_OVERRIDE`, so `?format=csv`is read by content negotiation before the view runs. The first`/export/`endpoint must register a CSV renderer (and a PDF one), or this convention must rename the parameter (e.g.`?file=csv`). The web client (`web/src/data-table/request-export.ts`) sends `format=csv` and changes in one place. | Accepted |
| Rules                                          | Per-key parameters with versions and `effective_from`; never overwritten. Mobile downloads a snapshot with a `rules_version` hash.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Catalogs                                       | `/catalogs/{slug}/items/`; "Other (specify)" item is fixed and cannot be deactivated (`409`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Auth                                           | Mobile: opaque access + refresh tokens bound to a registered device (`Authorization: Bearer <access>`). Web: Django session cookie + CSRF token (`SameSite=Lax`, `Secure`, `HttpOnly`). Same user model and permissions. Details in the next three rows.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Live data                                      | Django Channels WebSocket for live shift positions. Path and auth defined in #19.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Pending (#19)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| User-facing text                               | The API never returns user-facing text. It returns `code` + `params`; mobile and web translate with `packages/i18n`. Exception: catalog item labels configured per organization (`label_es`, `label_en`) are data. The retained void reason of a source (`void_reason_label_es`, `void_reason_label_en` in transfer source lifecycle, #337/#405) is the label of its catalog item, so it follows this exception: it is returned as data (null when the item no longer resolves), clients prefer their language and fall back to the `reason_code` translation; no fixed system copy ever travels this way. The password reset email is the one other exception: its text lives in backend templates per locale (es-MX default, en), because an email is not an API response.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Time                                           | All timestamps ISO 8601 UTC; organization timezone and epi week from `/me/`. Field events keep `device_time` + `server_received_at`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Session identity (#82)                         | Every authenticated `/api/v1/` response (session or device token) carries `X-Session-Identity`: an opaque 128-bit HMAC-SHA-256 (key derived from `SECRET_KEY`) of user id + active organization id + session id (`core/session_identity.py`). It is a pseudonymous per-session identifier, not reversible and not forgeable by a client (it is derived from personal identifiers, so treat it as pseudonymous data: it stays out of logs and URLs). It changes with the user, the organization (`X-Organization`; for `/me/` the active one, empty when several memberships and no header) and the session (every login is a new session). Anonymous and non-`/api/v1/` responses do not carry it, and neither do error answers where the organization was not resolved (403 `no_active_membership`, 400 `organization_header_required`, 404, 405): the client compares only successful (2xx) answers, which are the ones that carry data. The login answer carries the identity of the session it just created (including the organization named by `X-Organization`), so it equals the one of `/me/` and of every resource afterwards. **Cross-origin deployments** (web and API on different origins) must add `X-Session-Identity` to `Access-Control-Expose-Headers`, or the browser hides it from the client. All browser tabs share one session cookie, so a client cannot know from its own state which identity a response belongs to; the web client compares the header with the one it holds (taken from the accepted `/me/`) and discards a response that does not match. Not declared per operation in OpenAPI (it would be repeated on every response); documented here.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `GET /me/`                                     | `{ user: {id, username, email, first_name, last_name}, organization: {id, slug, name, country, timezone, languages[], epi_week: iso\|mmwr, label_phone, support_contact, logo_url} \| null, profiles: [{slug, label_es, label_en}], permissions: ["<resource>.<action>"] (sorted, unique, union of active profiles), scope: {centers: {mode: none\|selected\|all, ids: []}, quadrants: {mode: none\|selected\|all, ids: []}}, organizations: [{slug, name}], limits: {void_reason_min_length, void_reason_max_length} }`. Exempt from the multi-membership `400`: with several memberships and no header, `organization` is `null`, `profiles`/`permissions` are empty and `organizations` lists the choices. No active membership → `403 no_active_membership`. Epi week and support_contact are current organization settings; logo_url is null until a validated raster exists.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `GET /health/`                                 | `{"status": "ok"}`; no authentication, no organization, no throttling.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Error codes (#2)                               | `validation_error` (400, with `fields`), `parse_error` (400), `organization_header_required` (400), `profile_organization_mismatch` (400), `not_authenticated` (401), `permission_denied` (403), `no_active_membership` (403), `not_found` (404), `method_not_allowed` (405), `already_voided` (409), `throttled` (429, with `Retry-After`), `server_error` (500). Field error `params` is `{}` until a rule needs parameters. Unauthenticated requests are `401` (session auth sends `WWW-Authenticate: Session`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| OPTIONS                                        | Denied (`403`) on scoped resources: there is no permission code for `metadata`, so serializer metadata is not exposed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Permissions                                    | A profile holds permission codes `<resource>.<action>`; a view declares `required_permissions` (action → code) and DRF `HasPermissionCode` checks the code of the current action against the union of the user's active profiles in the active organization.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Field snapshots (#3)                           | `GET /field/catalog/` and `GET /field/rules/` return the whole configuration in one compact body with a `version` (SHA-256 of the canonical JSON of the content). The same value is the `ETag` (`"<version>"`); `Cache-Control: private, no-cache`; `Vary: X-Organization` (the answer depends on the active organization). A matching `If-None-Match` (weak `W/` prefix and `*` accepted) gets `304` with no body, after authentication and permissions are checked. Catalog snapshot: `{version, catalogs: [{slug, label_es, label_en, is_open, items: [{id, code, label_es, label_en, icon, sort, is_other, requires_photo}]}]}`, active items only, "Other" last; a blank `label_en` means "use `label_es`". Rules snapshot: `{version, next_change_at, parameters: [{key, value_type, unit, value, effective_from, version_id}], contacts: {work_phone, emergency_phone}}` (#327: typed E.164 call numbers or `null`, part of the hash); `value` is a JSON number, or `null` when the parameter has no value yet ("not configured"); versions scheduled for later and voided versions are left out, and the earliest scheduled one is `next_change_at` (it is part of the hash). The `version` is a consistency token: the values that applied at a past instant come from the version history, not from the hash. Mobile refreshes when sync reports a new `catalog_version` / `rules_version` (#5), on login (`If-None-Match`) and when `next_change_at` passes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Rule parameters (#3)                           | `GET /rule-parameters/` and `GET /rule-parameters/{key}/` (lookup by key): `{key, value_type: integer\|decimal, unit: m\|km_h\|s\|min\|day\|week\|count\|km_l, min_value, max_value, value, effective_from, version_id, next_change_at}`. `GET /rule-parameters/{key}/versions/` is the history, newest first (voided versions only with `?include_voided=true`; any value other than `true` or `false` is `400 validation_error` with `fields.include_voided`; the filter runs before paging), and `GET .../versions/{id}/` one version; each is `{id, value, effective_from, effective_date, reason, status: scheduled\|in_force\|superseded\|voided, created_by, created_by_username, created_at, voided_at, voided_by, voided_by_username, void_reason_code, void_reason}` (usernames are the only author data exposed, are `null` for seed versions and are kept for users who left the organization; `GET .../versions/{id}/` returns a voided version regardless of the filter). `POST .../versions/` takes `{value, effective_from, reason}` where `effective_from` is a local calendar date (`YYYY-MM-DD`): today takes effect immediately (several versions for today are allowed; the latest `effective_from` wins, so a seeded value can be corrected on day one), a future date at 00:00 in the organization's timezone (at most 365 days ahead, one non-voided version per date), a past date is rejected. `POST .../versions/{id}/void/ {reason_code, reason?}` voids a version that has not taken effect yet (`409 version_not_scheduled` otherwise, `409 already_voided` twice): it stays in the history, leaves the value in force and the snapshots, and frees its date. There is no `PUT`, `PATCH` or `DELETE` on versions (`405`); parameters are created by the seed, so there is no `POST` on `/rule-parameters/`. Parameters are per organization (no regional override). The seed has 16 parameters; `revisit_interval_days` (integer, unit `day`, default 7, range 1 to 28) comes from decisions OP02/OP03. `pin_max_attempts` (#209) is an integer count, default 3, inclusive range 1 to 10, delivered through the existing rules snapshot; rerunning `seed_organization_defaults --apply` adds it to older organizations without overwriting their versions. | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Catalog items (#3)                             | `GET /catalogs/` lists catalogs with integer `version` (created by the seed, no `POST`). Item reads add read-only integer `catalog_version` (same-read catalog revision), `usage_count`, compatible `in_use`, `created_by`/`created_by_username`, nullable `deactivated_at`, `deactivated_by`/`deactivated_by_username` (#182). `GET/POST /catalogs/{slug}/items/`, `GET/PATCH /catalogs/{slug}/items/{id}/`; no `PUT` or `DELETE`. `POST` takes `{code, label_es, label_en?, icon?, sort?, requires_photo?}`: `code` is lowercase (`^[a-z0-9][a-z0-9_-]*$`, max 64) and `other` is reserved for the fixed "Other" item; `icon` is `^[a-z0-9-]+$` (max 64); `sort` is 0 to 10000, and an omitted `sort` appends after active non-Other items (inactive sorts are ignored). `PATCH` edits labels, icon, `sort` (individual edit; atomic reorder uses `POST .../items/reorder/ {version, ordered_ids}`) and `requires_photo`; `code`, `is_other` and `is_active` are ignored. `POST …/deactivate/` and `POST …/activate/` accept optional `{version: nonnegative integer}` (#280); absent body/version retains unconditional behavior. Supplied versions compare atomically with the locked catalog revision before mutation or no-op; stale intent is `409 catalog_version_conflict`, even when the requested state already matches. Matching repeated actions remain no-ops. Item write responses carry their exact write-time `catalog_version`, unaffected by a later writer before serialization; conditional Undo sends that returned version. Action/object/organization access precedes version validation. A catalog holds at most 200 active items. A catalog slug or item of another organization is `404`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Error codes (#3, #182, #280)                   | Reorder and conditional availability use `409 catalog_version_conflict` and `400 validation_error` with `fields.ordered_ids` code `reorder_ids_mismatch`. Field errors (`400 validation_error`, `fields`): `duplicate_code` and `reserved_code` (item `code`), `sort_exhausted` (item `sort`), `effective_from_in_past`, `effective_from_too_far` and `duplicate_effective_date` (version `effective_from`), `not_an_integer` and `out_of_range` (version `value`; `out_of_range` params are `{min, max}`, `null` when unbounded). Plus `409 other_item_cannot_be_deactivated`, `409 catalog_item_limit_reached` and `409 version_not_scheduled`. Services raise `core.exceptions.FieldValidationError` to report a coded field error with `params`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Permission codes (#3)                          | `catalog.read`, `catalog_item.create`, `catalog_item.update`, `catalog_item.deactivate`, `catalog_item.activate`, `rule_parameter.read` (parameter list and snapshot), `rule_parameter_version.read` (history), `rule_parameter_version.create`, `rule_parameter_version.void`. Seeded once per profile created by the seed: `admin` all; `courier`, `supervisor`, `entomologist`, `community_promoter` `catalog.read` and `rule_parameter.read` (the field snapshots need them). Admin lists of items also run under `catalog.read`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Auth endpoints (#4)                            | `GET /auth/csrf/` `204` + CSRF cookie. `POST /auth/login/` `{username, password, device_id?, app_version?, label?}`: with `device_id` (mobile) `200 {access, refresh, me, server_time}` and the `Device` is registered or updated in the active organization; without it (web) `200 {me, server_time}` + session cookie, CSRF enforced (`403 permission_denied` without it; send the cookie value as `X-CSRFToken`). `POST /auth/refresh/` `{refresh, device_id}` `200 {access, refresh, server_time}`. `POST /auth/logout/` `204`, idempotent (web: ends the session, CSRF enforced; mobile: revokes the session, also with an expired token). `POST /auth/password-reset/` `{email}` `202` with an empty body, always. `POST /auth/password-reset/confirm/` `{uid, token, new_password}` `204`. Token responses are `Cache-Control: no-store`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Tokens (#4)                                    | Opaque random tokens, stored only as SHA-256 digests in `TokenPair` rows (one per issued pair; live families kept in full, ended families pruned by retention #54, device session audit rows kept). Access: 15 min. Refresh: 30 days idle, single use: exchanging it consumes the pair and issues a child pair. A consumed refresh token presented again inside 60 s is a lost response and is accepted once more (a sibling pair; every pair issued in the window stays valid, and the replaced access token works until the window closes) **only if no token issued after it has been used**; and the parent has fewer than 3 children; otherwise, outside the window, the whole session is revoked; beyond the cap the duplicate is refused with `429 throttled` and `Retry-After` until the window closes, without revoking (`refresh_reuse`, logged `refresh_reuse_detected`; accepted duplicates are logged `refresh_grace_retry`). Per parent only the first sibling ever used (access token used or refresh exchanged) is valid: using or refreshing another sibling afterwards revokes the session (`refresh_reuse`). Logout and the final upload also require the current pair (not replaced beyond the window, not a retired sibling). Refresh also revokes the session when the user is deactivated or the pinned membership ended. A mobile session pins its organization: `X-Organization` naming another one is `403 no_active_membership`. A login on a device supersedes the user's earlier sessions on it (`superseded`). Lifetimes are env settings [PENDING client].                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Devices and revocation (#4)                    | `GET /devices/` (`?is_revoked=`, `?user=`, page-number paging) and `GET /devices/{id}/` need `device.read`; `POST /devices/{id}/revoke/` needs `device.revoke` (lost phone: the device cannot log in again, its sessions are revoked, idempotent); `POST /users/{id}/revoke-device-sessions/` needs `user.revoke_device_sessions` and answers `200 {revoked_sessions}` (only that organization's sessions; a user with no membership in the organization is `404`). Both revoke endpoints take an optional `{allow_final_upload: bool}` (default `false`). A revoked session is `401 session_revoked` on the next request. **Final upload:** only when an administrator revokes with `allow_final_upload: true` (reasons `admin_revoke` or `device_revoked`), the phone may make one more upload on views that use `accounts.final_upload.FinalUploadMixin` (`/field/sync/` in #5), until `AUTH_REVOKED_FINAL_UPLOAD_HOURS` after the revoke. The mixin spends it in the request's transaction (a failed request gives it back), answers `X-Session-Revoked: true` and sets `is_final_upload`: #5 marks those events `in_review`. A password change withdraws every pending final upload.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Error codes (#4)                               | `401`: `invalid_credentials` (bad password, unknown or inactive user: always the same), `invalid_token` (unknown, malformed, wrong `device_id`), `token_expired`, `session_revoked`. `403`: `device_revoked`, `device_organization_mismatch`. `400`: `invalid_reset_token` (also for expired, used or tampered links), plus `validation_error` with the password validator codes in `fields.new_password` (`password_too_short`, `password_too_common`, `password_entirely_numeric`, `password_too_similar`). `429 throttled` for rate limits and lockout, with `Retry-After`. A `401` about a bearer token (`invalid_token`, `token_expired`, `session_revoked`) carries `WWW-Authenticate: Bearer`; other 401s carry `Session`. A view whose first authenticator is the bearer one (`/field/sync/`) also answers a request with no credentials `401 not_authenticated` with `WWW-Authenticate: Bearer` (not `Session`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Login protection (#4)                          | Rate limits per username + address (10/min) and per address (30/min) on login, 30/min on refresh, 5/hour on reset requests and 20/hour on reset confirmations: keyed by DRF `get_ident`, so `X-Forwarded-For` counts only up to `DRF_NUM_PROXIES` (required in production). Lockout: 5 failures per username + address in 15 min lock that pair for 15 min (even with the right password); failures for unknown usernames count too. Reset emails: at most 3 per address and hour (`AUTH_PASSWORD_RESET_EMAILS_PER_ADDRESS_PER_HOUR`); trade-off: whoever knows an address can use its quota and delay the owner's reset until the hour passes. Auth events go to the structured logger `accounts.auth` (`login_succeeded`, `login_failed`, `login_locked_out`, `login_refused` with its `reason`, `refresh`, `refresh_grace_retry`, `refresh_reuse_detected`, `logout`, `sessions_revoked`, `device_revoked`, `password_reset_*`; organization, user, device, IP, keyed username fingerprint; never passwords, tokens or emails).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Field sync (#5)                                | `POST /field/sync/` uploads a sync batch and pulls changes in one request: bearer device token only, permission `field_event.sync`, body `{device_id, sent_at, cursor?, events: [{id, type, schema_version, device_time, payload, shift_id?, gps?, rules_version, catalog_version, manual_capture, voids_event_id?}]}`, answer `{server_time, results: [{id, status, code, params}], changes: {cursor, reviews, catalog_version, rules_version, has_more}}`. Idempotent by event id, one batch per courier at a time (`429 sync_in_progress`), per-event results in request order, clock skew measured with `sent_at`, strict signed cursor, final upload from a revoked session lands `in_review` with `X-Session-Revoked: true`. Full contract, code tables, limits and the handler registry: [`sync.md`](sync.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Error codes (#5)                               | Batch: `400 invalid_cursor`, `403 device_mismatch`, `413 payload_too_large` (body bytes, more than `SYNC_MAX_EVENTS` events, or Django's own body limit), `429 throttled` per device, `429 sync_in_progress` (another batch of the same courier is running; `Retry-After`). Per event (`results[].code`): `unsupported_event_type`, `unsupported_schema_version`, `invalid_payload`, `event_payload_too_large`, `event_id_conflict`, `void_target_not_found`, `void_target_not_owned`, `already_voided`, `void_reason_code_unknown` (`rejected`); `clock_skew`, `final_upload_after_revoke`, `void_reason_code_deactivated` (`in_review`); `accepted`. Translated by the phone from `packages/i18n` (`sync.result.*`, `sync.batch.*`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Review items (#5)                              | `GET /review-items/` (permission `review_item.read`; cursor paging, newest first; `?kind=rejected\|in_review`, `?code=`): `{id, event_id, event_type, kind, code, params, courier, device, created_at}`. Read-only: review decisions (accept, void, open incident) are #22.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Permission codes (#5)                          | `field_event.sync` (seeded for `courier`), `review_item.read` (seeded for `supervisor` and `admin`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Shifts (#68)                                   | `GET /shifts/` (page-number paging; `?status=open\|closed`, `?courier=<user id>`, `?date_from=` and `?date_to=` as `YYYY-MM-DD`, inclusive, in the organization's time zone, on the phone's opening time; `date_to` before `date_from` is `400 validation_error` with `fields.date_to` `date_range_inverted`) and `GET /shifts/{id}/` need `shift.read`; newest first. Shift: `{id, courier, device, motorcycle, motorcycle_code, status, opened_at_device, opened_event, odometer_open_km, open_note, closed_at_device, closed_event, odometer_close_km, close_note, checks: [{id, item, item_code, result, note}], created_at}`. Read-only: shifts are written by the `shift.open` / `shift.close` sync events (`sync.md`). Shift identity remains the UUID generated by the phone; the server also assigns a human `code` exposed by the open-shift recovery snapshot (#383). Another organization's shift is `404`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Permission codes (#68)                         | `shift.read` (seeded for `supervisor` and `admin`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Shift work summary and observation loop (#444) | `GET /shifts/{id}/work-summary/?page=&page_size=` needs `shift.read` over the shift (same scope as `GET /shifts/{id}/`; foreign or unreadable id `404`): `{points, readings, placements, checks, removals, releases, incidents: [{id, code}], items: {count, next, previous, results: [{id, type, code, device_time, status, link: {kind, code} or null}]}}`. Counts and `items` come from the shift's effective sources: accepted, not voided, excluding `track.segment` and `shift.observation_reply`; `points` are the distinct sampling points placed or visited, `readings` the stored ovitrap readings, `items` ordered by phone time and paged on the server (constant query count). `GET /shifts/{id}/` adds `validation.courier_state` (`awaiting_courier`, `reply_received` or null) and each `validation_timeline[].replies`: `{id, decision, event, note, evidence_ids, device_time, server_received_at, created_by}`. Operation notices (`docs/notifications.md`): `shift.observed`, `shift.approved`, `shift.reply_received`, `relocation.pending`, `relocation.decided`, `permit.suspended`, `device.not_uploading`; notification `object_ref.kind` also admits `shift`, `relocation`, `permit`, `device`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Courier track (#370)                           | Permission `courier_track.read` (seeded for `supervisor`, `coordinator` and `admin`; never `courier`), scoped like shifts (`readable_shifts`: motorcycle center plus the subject vector). `GET /shifts/positions/` (not paged, bounded by open shifts): `[{shift_id, shift_code, courier, motorcycle_code, lat, lng, accuracy_m, recorded_at, received_at}]`, the last position of every readable **open** shift that has a stored segment; shifts without one are absent. `recorded_at` is the phone's clock, `received_at` the server receipt of that segment. `GET /shifts/{id}/track/`: `{shift_id, status, segments: [{id, started_at, ended_at, received_at, positions: [[offset_s, lat, lng, accuracy_m]]}], pending_review_count}`, segments ordered by `started_at` (phone clock), offsets in seconds from the segment's `started_at`; segments of voided sources are excluded and `pending_review_count` counts `track.segment` events of the shift stored `in_review`, not voided and without a terminal review decision (never drawn). Unknown, foreign, out-of-scope or non-UUID id: `404`; without the permission: `403`. Each successful read inserts one `TrackViewReceipt` per viewer, kind (`live` / `track`), shift and UTC hour (insert-only, repeats absorbed). Written only by the `track.segment` sync event (`sync.md`); no writes, no exports, no user-facing text.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Error codes (#68)                              | Per event (`results[].code`, see `sync.md`): `shift_already_open`, `motorcycle_unknown`, `motorcycle_blocked`, `motorcycle_in_use`, `odometer_out_of_range`, `shift_not_open`, `shift_event_not_voidable` (`rejected`); `odometer_decreased`, `severe_check`, `captured_after_shift_close` (`in_review`). Translated from `packages/i18n` (`sync.result.*`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Motorcycles (#72)                              | `GET/POST /motorcycles/`, `GET/PATCH /motorcycles/{id}/`; no `PUT` or `DELETE`. Page-number list ordered by `code`, then `id`; exact `?code=`, `?is_blocked=true\|false`, `?include_voided=true`. Create accepts `code` (50 characters) and optional `plate` (20); PATCH accepts only `plate`. Code is immutable after creation: any `code` key in PATCH (even unchanged) is rejected with `400 validation_error`, `fields.code: [{code: immutable_code, params: {}}]`. Correct a wrong code by voiding the motorcycle and creating a new one with the correct code; the original code remains reserved. This protects schema-1 offline events, which resolve motorcycles by code; there are no aliases. Response: `{id, code, plate, is_blocked, blocked_reason, created_at, created_by, voided_at, voided_by, void_reason}`; audit/block/void fields are read-only. Codes are case-sensitive and unique per organization, including voided motorcycles; duplicate creation is `400 validation_error`, `fields.code: [{code: duplicate_code, params: {}}]`, also under concurrency. Another organization's id is `404`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Motorcycle correction (#72)                    | `POST /motorcycles/{id}/void/ {reason_code, reason?}` uses the shared void resolver (#80; `unblock` keeps a free-text `{reason}` under the #32 validator), returns the motorcycle and retains history. Open shift: `409 motorcycle_in_use`; repeated void, edit or unblock of a voided motorcycle: `409 already_voided`. Voided motorcycles cannot open a shift (`motorcycle_unknown`). `POST /motorcycles/{id}/unblock/ {reason}` uses the same validator (default minimum 10 visible characters), clears both block fields and inserts `MotorcycleBlockEvent` with actor, time, previous block reason and normalized reason atomically. Returns the motorcycle; already unblocked is `409 motorcycle_not_blocked`, without another event. Invalid reasons are checked before state. Severe-check blocks also insert an event referencing the field event; PostgreSQL forbids audit UPDATE/DELETE. Error messages: `errors.api.motorcycleNotBlocked`, `errors.api.motorcycleInUse`, `errors.api.duplicateCode`, `errors.api.immutableCode` in es-MX/en.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Motorcycle field snapshot (#72)                | The existing `GET /field/catalog/` payload adds `motorcycles: [{id, code, plate, is_blocked, blocked_reason}]`, ordered by code/id. Blocked motorcycles remain visible with their reason; voided and foreign ones are excluded. The content participates in the existing `version`/ETag, `If-None-Match`/`304` and sync `catalog_version`; `private, no-cache` and `Vary: X-Organization` are unchanged. [ASSUMPTION] The compact fleet list is organization configuration under the snapshot's existing `catalog.read` permission; fleet resource endpoints require `motorcycle.read`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Motorcycle permissions (#72)                   | `motorcycle.read` for fleet lists/details; `motorcycle.manage` for create/PATCH/void; `motorcycle.unblock` for unblock. Seeded once through existing defaults: admin gets all three, supervisor gets read/unblock, courier gets read. Revoked codes and custom profiles are preserved. [ASSUMPTION] Admin may also unblock; void refuses a motorcycle in an open shift.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Accepted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

## Organization administration (#99)

`GET /centers/` is a page-number list of active centers visible to center.read,
with `{id, code, name}`, exact `?code=`, `?search=` and `?ordering=code|name`.
`GET /centers/{id}/` also resolves inactive historical centers in scope. Scope is
explicit per dimension: none denies, selected checks its UUID ids (empty denies),
all requires an explicit grant. A new center never expands selected. Permissions,
center and applicable quadrant must be covered by one effective profile grant
intersected with the membership. Org-only configuration checks its action code.
Selected quadrant ids now resolve to real organization/center-owned geography rows (#108); unresolved legacy ids never grant new access.

`GET/PATCH /organization/` reads or versions current name/timezone/languages/
epi_week/label_phone/support_contact/work_phone/emergency_phone (#327: optional
E.164, `invalid_e164` field code; blank means not configured). PATCH requires expected_revision; there is no
POST organization creation. `GET /roles/`, `PUT /roles/{id}/permissions/` accepts
`{permissions, scope, expected_revision}`. `GET/POST /memberships/` and
`POST /memberships/{id}/change-scope/` keep shared User identity; create accepts
`{user: UUID, profiles: UUID[], scope}`, change accepts
`{scope, expected_revision, profiles?: UUID[], is_active?: boolean}`. List reads use
role.read, writes role.update; organization settings use organization.read/update.
Membership filters are user, profiles, is_active; ordering/search are server-side.
Foreign or out-of-grant references return 404; absent action grants return 403.
Scope grants cannot exceed the actor's effective grant for the assigned action.
Government is portal.read only, never internal or mixed with internal profiles.

Revisions are monotonic; 409 stale_revision and last_administrator return safe
blocked_by entries. Concurrent administration is serialized per organization;
try-lock contention returns 429 administration_in_progress + Retry-After 1.
Every successful settings/role/membership change appends an immutable authored
configuration snapshot. Baselines and seeds have a null platform author.

`POST /organization/logo/` accepts multipart `{logo, expected_revision}` with
organization.update; `GET` returns authorized same-origin image/png with
organization.read, private/no-store and nosniff. `GET /me/` exposes explicit scopes,
epi_week, label_phone and support_contact. Its scope is a display projection;
action/object checks use the original paired grants. A logo_url is an API path,
never a storage URL. No approved asset means null/initials. **[ASSUMPTION]** The
no-dependency fallback accepts only validated <=1 MiB, <=1024x1024 noninterlaced
8-bit RGB/RGBA PNG, strips metadata and rejects invalid magic/CRC/pixel streams.
Other image formats need a verified sanitizer integration before acceptance.

Catalog item projections add `protected`, integer `usage_count`, compatible
`in_use = usage_count > 0`, `created_by` / `created_by_username` and nullable
`deactivated_at` / `deactivated_by` / `deactivated_by_username`. Counts sum existing
organization-scoped historical references; seed authors are null. Activation
clears deactivation metadata. Protected Other cannot be
edited (409 other_item_protected) or deactivated (existing #3 code); it remains
last. Deactivated items remain in admin reads with their labels and references.
OP01's nine catalogs coexist with #80's void-reason catalog (decision 91 supersedes
OP15); void validation is unchanged. The 13 versioned launch rules have the
OP03/OP04/MO02-MO04 bounds/defaults documented in rules/README.md. Fuel min must
remain below max through scheduled transitions (400 fuel_bounds_conflict).
R02/R03 retain organization-only rules, no backdating, historical evaluation and
ETag/next_change_at refresh. No new sync events or result codes are added.

## Geography editor (#108, B-11)

All routes are under /api/v1. Organization is derived from membership, including
pinned bearer device authentication; the web retains session cookie plus CSRF.
No organization URL/body selector, risk color or permit authority is introduced.

- GET/POST /quadrants/; GET /quadrants/{id}/. Creation takes {center,code,geometry}
  and creates immutable identity plus revision 1. GET/POST /quadrants/{id}/versions/;
  POST takes {geometry,expected_revision,point_resolutions?:[{point,decision,evidence,location?}]}.
  Returns 201 {version,spacing_warnings}. The first publication of a platform-created
  unversioned identity expects revision 0; HTTP-created identities start at 1.
- GET/POST /blocks/; GET /blocks/{id}/. Creation takes {quadrant,code,geometry}.
  GET/POST /blocks/{id}/versions/ append block polygons with {geometry,expected_revision}.
  Blocks must initially fit the quadrant; a new block polygon cannot exclude active
  points (409 unresolved_points). Existing block history survives a quadrant edit.
- GET/POST /sampling-points/; GET /sampling-points/{id}/. Creation takes
  {block,code,location:[lon,lat]}; GET/POST /sampling-points/{id}/versions/ relocates
  with {expected_revision,location}. Writes return 201 {point,spacing_warnings}.
  Point code and block never change; retired identities keep reserving their code.
- GET /blocks/suggestion/?quadrant=<uuid> returns proposals with geometry, four
  distinct interior points and requires_review=true; existing blocks are subtracted. Read-only; nothing is published.

Lists/history use page-number paging; coded identities support exact scoped ?code=,
search and ordering=code|created_at (descending with -). Quadrants filter center;
blocks filter quadrant; sampling points filter quadrant/block. Foreign or ungranted
filter references return 404, just like unknown references. Identity list/detail
?captured_at=<ISO instant> projects the version active at capture (null before the
first publication). The temporal selectors also resolve block and point history;
latest current version is the highest revision, never an in-place overwrite.

quadrant.read authorizes reads/suggestions; quadrant.publish creates quadrants,
blocks and publishes polygons; sampling_point.create creates/relocates points.
Admin/coordinator receive all three once; supervisor read only. Every applicable
permission AND center AND quadrant must be covered by one existing effective
profile/membership grant. Foreign organization/center/quadrant/block/point returns
404 without disclosing existence; absent action codes default to 403. Scope creation
requires an explicit quadrant all grant because a new UUID cannot be preselected.

Polygon only, coordinates [lon,lat], finite WGS84 bounds, closed rings, valid holes;
MultiPolygon/other types, self intersections and antimeridian-crossing polygons
are 400 validation_error with fields.geometry/invalid_geometry. Boundary is inside.
All outside active points need exactly one evidenced keep/move/remove decision.
Move must enter the proposed quadrant; keep explicitly accepts an outside location;
remove appends retirement, never deletes. Missing decisions return 409
unresolved_points with safe blocked_by point ids from the authorized quadrant.
Extra/duplicate decisions return 400 invalid_resolution_set; foreign points are 404.
Every later polygon edit must resolve still-outside kept points again.

Organization NO KEY UPDATE precedes Quadrant locks; authorization and revision are
re-read inside that transaction. A stale expected_revision returns 409 stale_revision
with safe blocked_by. Simultaneous valid publications serialize to one successor and
one 409. Database lock timeout/deadlock is retryable 429 geography_in_progress with
Retry-After: 1. No User/Device/Session/Token locks or external IO are taken below it.

Spacing reads rules.selectors at check time: min_distance_same_block_m, default 50,
bounds 10..200 metres. Distances strictly below it return spacing_below_minimum
warnings ({point,distance_m,minimum_m}); equality after micrometre rounding is allowed. Haversine uses mean
Earth radius 6371008.8 m, <=0.6% ellipsoid error. Keep/move publication also reports
spacing warnings. No sync events/result codes change, so docs/sync.md and sync i18n
remain unchanged. Error envelopes keep code/detail, fields only on 400 and safe
blocked_by on 409. See geography/README.md for choices and acceptance mapping.

### Fleet operations (#103)

Motorcycles keep their existing viewset and immutable code. Nullable `center`
references organizations.Center; only explicit all-center grants see unassigned
motorcycles. Reads require motorcycle.read, writes motorcycle.manage and named
inspection clearance motorcycle.service_clear. Effective action/center grants
intersect as usual; no motorcycle quadrant relation is invented. Foreign or
out-of-scope parent/center/courier references return 404. GET /motorcycles/ adds
?center=; responses add center, revision and read-only metrics (last_service,
next_service_due_km/date, latest_odometer, latest_efficiency, efficiency_status,
due_metric_provenance). Null intervals mean unconfigured service thresholds.

GET/POST nested /motorcycles/{id}/services/ and /responsibility-letters/ append
immutable authored history; POST .../{record_id}/void/ resolves the shared catalog
and preserves original content/dependents. GET /fuel-loads/ is page-number paged
with motorcycle/courier/efficiency_status/date_from/date_before filters and server
ordering. GET /incidents/ lists severe-check block audits plus is_cleared and
cleared_at inspection state, with page-number paging/server ordering.

#296 adds fleet-only optional `motorcycle=<UUID>` to that existing incident GET
collection (omitted kind remains fleet). Current motorcycle.read precedes reference
discovery. The parent uses the existing tenant/effective-center Motorcycle queryset:
unknown, foreign and denied UUIDs share 404; malformed/blank values return
400 validation_error under fields.motorcycle. Repeated values use the last one.
The exact parent filter precedes count/order/page; an authorized empty parent is
an accepted empty page. No quadrant dimension or unrelated grant is borrowed.
`kind=reported` continues ignoring this unsupported query, even when malformed.

Each fleet row adds read-only `clearance: {id, created_at, reviewer, reason,
evidence_ids} | null`, containing only its real InspectionClearance. Reviewer is
the actual User UUID; evidence_ids are original public upload UUIDs, not URLs or
download grants. Existing fields, including is_cleared/cleared_at, are unchanged.
Current motorcycle.read permits the audit without manage/service_clear/field.upload;
private downloads retain their current exact-fault read checks. Only the two nested
history GET lists advertise existing optional boolean include_voided metadata:
runtime still recognizes case-insensitive literal true, with no new parsing or
query parameters on POST/void actions.

POST /motorcycles/{id}/clear-fault/ accepts
{fault_id,evidence_ids,reason,expected_revision}. Evidence is a nonempty UUID list;
[ASSUMPTION] references are opaque until uploads exist. Reason uses shared normalized
10-visible-character minimum/1000 maximum validation. It appends a named clearance
and unblock audit atomically, preserving all other blockers and open allocations.
409 motorcycle_revision_conflict, motorcycle_fault_not_open or
motorcycle_inspection_required carry safe blocked_by without fields. Legacy
unblock cannot bypass an open audited severe fault. Contention is existing retryable
429 sync_in_progress. Service schedules and fuel rule/baseline provenance are
immutable; in-review fuel is provisional, excluded from metrics pending #22.
See fleet/README.md and sync.md for fuel schema 1 identity/Decimal semantics.

## Ovitrap provenance (#111, B-14)

Read-only GET /ovitraps/, /readings/, /bags/ and /{uuid}/ details under /api/v1.
Page-number paging; stable ordering by -created_at,id (bags also support code
ordering/search). Filters: code (UUID for ovitrap/reading, human code for bag),
status=active|voided|all, point=<sampling point UUID>, week=YYYY-Www (local epi week).
Lists default active; details include voided history. ?code= is exact and scoped.
Foreign point filters, foreign-org/center/quadrant detail references return 404.
ovitrap.read authorizes identities; reading.read authorizes readings/bags; actions
default-deny. Organization is resolved from membership/pinned bearer session.
Session cookie + CSRF remains the web contract. No HTTP mutation/DELETE is added.

Responses expose event_id, device_time, server_received_at, GPS, manual_capture,
rules_version/catalog_version (phone tokens), evaluated_rules/rule_version_ids,
author/timestamps, status and void metadata. Ovitrap includes historical point
version and opaque supply/evidence refs. Reading includes finding identity/code/
historical labels, conditional boolean eggs, conditions, paddle type, epi week,
lagged/index exclusion provenance, is_countable and bag link. Bag includes unique
org code, reading, collector and original field flags. Lagged paddles remain
countable. Voids/corrections retain original records and event ingest status.

GET /field/catalog/ archives delivered snapshots immutably by organization/hash;
its wire format/ETag is unchanged. Ovitrap handlers resolve submitted catalog_version
against that archive. Missing pre-archive versions review, unknown snapshot choices
reject, known now-inactive choices review. Findings add closed-house/absent/destroyed
and protected Other; paddle-type adds standard/Other. max_gps_accuracy_m is versioned
(default 50, inclusive 1..200 m, assumption pending pilot confirmation). No
index-exclusion rule exists: is_index_excluded=is_lagged is an explicit assumption.
Sync event schemas/codes and no-effects review policy: sync.md. Full lead decisions,
lock order and acceptance map: ../backend/ovitraps/README.md, ADR 99.

Ovitrap identity isolation (#111 adversarial correction): the physical phone UUID
is stored as client_uuid, unique per organization. A separate server-generated PK
is used only for internal relations. Ovitrap responses retain physical UUID as
id/code, /ovitraps/{id}/ and ?code= resolve that UUID inside organization/scope, and
reading.ovitrap returns the same physical UUID. Identical phone UUIDs can coexist
in different organizations without changing either organization's outcome or
exposing the other row. No public response/type shape or sync result code changes.

## Scheduling and risk provenance (#109, B-12)

All routes are under /api/v1; organization comes from membership/pinned device
session. Session cookie + CSRF remains the web contract; no organization selector.
Permissions default-deny, always intersected with center AND quadrant EffectiveScope.

- POST /risk-category-import-uploads/ multipart file requires risk_import.apply,
  returns 201 {upload_id,sha256,size}. UTF-8 CSV (optional BOM), <=1 MiB and 5000
  data rows; header block_code,category with optional protocol. Unknown/duplicate
  columns rejected; XLSX deferred. Controls/NUL and formula prefixes = + - @
  (including behind whitespace) are coded errors and never echoed. Upload handler
  limits bytes before buffering, per-user THROTTLE_RISK_IMPORT_UPLOAD_RATE defaults
  10/hour **[ASSUMPTION]**. DB retains immutable bytes until attachments integration.
- POST /risk-category-imports/ {upload_id,week,source} returns 201 immutable
  {id,file_hash,preview_rows,errors,source,week_start,revision,applied_at,created_by,created_at}.
  week is a YYYY-MM-DD local date normalized with the organization's ISO/MMWR epi
  convention. source=official_import|company_rule; category=low|medium|high
  **[ASSUMPTION pending official scale]**; optional protocol normalized <=80 chars.
  Unknown/out-of-scope blocks share block_inaccessible; preview has no domain effects.
- POST /risk-category-imports/{uuid}/apply/ {expected_revision} returns stable
  {id,risk_import,applied_at,applied_by}; retries append nothing. Errors block all
  effects with 409 import_has_errors; stale=409 stale_revision; policy/scope
  mismatch=409 import_scope_mismatch; lost block scope/foreign upload/import=404.
  Risk versions and the application append atomically, never rewrite originals.
- GET /risk-categories/?week= with optional block,quadrant,code returns latest
  per block/week, including source,origin,protocol,revision and author/timestamps.
  Requires schedule.read; page-number paging; ordering=block__code|category|created_at,
  optionally descending (-). code is exact block code within scope.
- GET /quadrant-assignments/ requires schedule.read, page-number paging; optional
  courier,quadrant,center,code and ordering=code|load (optional -). Current effective
  rows expose quadrant/code/center/courier/revision/assignment_version/load/target/
  blockers. PUT requires schedule.manage and {quadrant_id,courier_id|null,
  expected_revision}, returns the exact new assignment revision and schedule_revision.
  Couriers must be active members with applicable field_event.sync authority.
  Old assignments remain available to capture-time selectors after supersession.
- GET /quadrant-assignments/history/ (#419) requires schedule.read, page-number
  paging, order valid_from desc, version desc, id. Optional quadrant and center
  (out of scope or foreign = 404) and courier (versions that gave that courier the
  quadrant or took it away; an unknown or foreign courier is an empty page). Rows:
  id, quadrant, code, center_id, courier|null, previous_courier|null, revision,
  valid_from, created_by|null. Assignments are superseded, never voided: there is
  no void reason to show.
- POST /schedule/generate/ {week}, schedule.manage, appends only missing scoped
  place/check tasks; returns {created,revision}. GET never writes. remove is omitted:
  master has no accepted removal lifecycle. Check due dates use historical
  revisit_interval_days and retain the rule version ids. At most one earliest-due
  check is planned per ovitrap/epi week; an active reading in that week suppresses generation. Missing policy returns
  409 revisit_rule_not_configured and rolls back the entire generation.
- GET /schedule/?week=&courier=&day=&quadrant=&center=&code= requires schedule.read.
  center (#419) keeps tasks of that center's sampling or release points; a center
  outside the caller's scope or organization is 404 before any task query.
  Day is optional YYYY-MM-DD within the epi week. Exact task code is
  point:action:YYYY-MM-DD. Page-number response includes results plus organization
  schedule revision, pending load by courier (null=unassigned), daily target.
  Task rows include ownership revision, risk category/source/origin/protocol,
  load/target and coded blockers (unassigned). Order is risk descending, due date,
  point code, action, id; no risk is lowest/null source. Loads use the full scoped
  filtered list before paging. Versioned daily_task_target defaults 40, count
  1..200 **[ASSUMPTION]**. Exceeding it never rejects work; it is a daily target,
  not measured capacity or a weekly aggregate. Each task resolves its due-day target.
- POST /schedule/reassign-pending/ {task_ids,courier,expected_revision},
  schedule.manage, deduplicates 1..200 ids and appends owners atomically. The
  expected revision is the PAGE schedule revision, not a task/assignment revision.
  Completed point/action/date effects reject the whole request with 409
  task_completed and only visible task ids/codes in blocked_by. Stale writers get
  409 stale_revision; old ownership remains. No original FieldEvent is changed.

All references/filters are scoped (foreign organization/center/quadrant=404);
unknown and inaccessible identifiers are indistinguishable. 400 uses code/detail/
fields only, 409 uses safe blocked_by, lock contention/deadlock is retryable
429 scheduling_in_progress with Retry-After: 1. Shared organization NOWAIT
NO KEY UPDATE locking precedes sorted courier try-locks and point locks; no network/storage/mail or account
locks occur inside. Existing User -> Device -> DeviceSession -> TokenPair order
is preserved. No void/delete endpoints, new sync events or result codes are added;
#22 owns review acceptance. Scheduling registers the assignments v5 bundle producer
and atomically emits scoped allocation/task deltas through #110 delivery APIs.
Accepted ovitrap placement/check and void also publish is_completed for the current
authorized task owner (#212), using the same point/action/local-date completion
projection as GET /schedule/. Reviewed events have no effect. Producer v3 introduced
that completion boundary; v4 adds explicit release tasks (#116), requiring bootstrap
recovery for old cursors without changing the older task branches.
See scheduling/README.md and ADR 117 for lead decisions and lock ordering.

Planning input dates use the same technical 2020-01-01..2100-01-01 window as
field sync; out-of-range week/day returns 400 out_of_range, never date overflow.

## Offline bundle additions (#110 / B-13)

| Contract                     | Rule                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /api/v1/field/bootstrap/ | Live pinned bearer device token, field.bootstrap, token/membership organization only; no final-upload entitlement. One courier try-locked transaction builds fixed assignments/supplies/permits/eligibility/history/map_manifests/quadrants/sampling_points/ovitraps lists and cursor.                                                                                  |
| Bootstrap metadata           | bundle_version (content hash/ETag), schema_version (opaque registered-schema hash), generated_at, scope_revision, cursor, catalog_version, rules_version, next_change_at, map_manifest_ready, capture_context (#289), optional nullable sample_capture (#139) and open_shift (#383). Private no-cache, Vary X-Organization; conditional 304 only after auth/permission. |
| Sync producer arrays         | Nine typed changes arrays with sequence/action/resource_type/resource_id/resource_version/data, plus nullable next_change_at and root capture_context (#289), sample_capture (#139) and open_shift (#383). Independent sequence pages; has_more if either stream remains. Existing event order and final-upload restriction are preserved.                              |
| Cursor v2                    | Signed o/u/s/c/r, bound to effective paired scope and field.bootstrap/field_event.sync codes; v1, expired or changed scope returns 400 invalid_cursor before ingest. Recover with bootstrap and retain unsent phone events.                                                                                                                                             |
| Producer isolation           | Registered schemas from AppConfig.ready(); producer filters organization/courier and applicable center/quadrant; defense-in-depth metadata check precedes serialization. Foreign rows remain undisclosed. Every change writer holds courier lock through domain write, append and commit.                                                                               |
| Maps                         | Licensed PMTiles manifests only; incomplete/unavailable/unlicensed assets keep readiness false. Native asset download/hash verification is separate (M-01).                                                                                                                                                                                                             |

See [sync.md](sync.md#bootstrap-and-projection-recovery-b-13-110) for version
compatibility, producer registration, recovery and the existing error-code table.

### Motorcycle change (#389 part 2)

`shift.motorcycle_change` schema 1 uses the existing sync endpoint, UUID replay,
double-time policy and result envelope. See [the payload and result contract](sync.md#shiftmotorcycle_change-389-part-2).
`Shift.motorcycle` now identifies the current/final motorcycle; immutable use 1
retains the original motorcycle and opening odometer. Own bootstrap/changes
`open_shift` follows the active use without a shape or producer-version change.

### Own open-shift recovery (#383)

Bootstrap and every normal sync changes page repeat optional nullable root
`open_shift: {shift_id: UUID, code: str, motorcycle_code: str,
opened_at_device: datetime, current_start_km: int} | null`. The reader exposes
only the authenticated organization's requesting courier's OPEN Shift, under the
existing courier lock. No open shift, or a revoked/final no-pull response, yields
null. The opening/closing facts change `bundle_version`/ETag. This additive root
metadata keeps `BOOTSTRAP_SCHEMA_VERSION` at 2 and all BundleProducer versions
unchanged, following the optional `sample_capture` contract (#139).

Recovery uses the existing schema-1 `shift.close`, server `shift_id`, required
`odometer_km` and optional `note`; the close precedes the next opening in
`device_time`. A second device of the same courier is authorized; another courier
or organization is not. `Shift.device` retains opening provenance and
`closed_event.device` records the actual closing device. No new permission,
event or office-close endpoint exists. The phone persists the snapshot through
its existing KV writer and routes `shift_already_open` through a fresh bootstrap
and the same close-before-open gate. See [sync recovery](sync.md#lost-shift-recovery-383).

### Paired current capture context (#289)

Bootstrap and changes add optional/nullable `capture_context`. A current-server
bootstrap 200 and every normal sync page, including an empty/initial page, emit:

```text
{schema_version: 1, permission: "field_event.sync", user_id: UUID,
 organization_id: UUID, scope_revision: opaque SHA-256,
 grants: [{centers: {mode: none|selected|all, ids: UUID[]},
           quadrants: {mode: none|selected|all, ids: UUID[]}}, ...]}
```

All object fields are required. Every whole grant comes from the SAME captured
ProducerContext, filtered to FIELD_EVENT_SYNC after existing membership/profile
intersection and government clamping. Keep pairs intact; never union dimensions
from different grants. Empty grants is known denial; absent/null/unsupported
normal metadata is unavailable. The existing canonical scope grammar applies to
each entry. Self user/org UUIDs come from ctx identities; no Me/admin requery,
profile inference, session secret, token, geometry or assignment is returned.
The live DeviceBearer route checks stay field.bootstrap for bootstrap and
field_event.sync for normal sync. This adds no grant or capture capability.

The root bundle contract advances 1→2, without changing SECTION_KEYS or any
producer version/payload. Outer schema_version stays an opaque hash; nested
capture schema is 1. Scope revision includes the root schema and captured
membership/profile generations. Old cursor r fails before ingest, including
revoke→regrant to identical grants. Context/root/cursor use the same computed
revision. Bundle ETag includes the context, excludes generated_at/cursor, and
changes on permission generation even with identical geometry. Authentication
and current permission checks still precede conditional 304. Hashes are equality
tokens, never owner identities, local generations or sortable revisions.

Normal HTTP omitted/null cursor decodes to ChangesCursor() and returns context
with initial changes; that is not a complete bootstrap. Final/internal no-pull
None returns null context and no download authority. An admin commit after ctx
capture may leave a coherent earlier observation; the next pull detects its
changed generation. No late configuration read/lock is introduced.

#138 owns the consumer: full-body context/foundations/readiness commit through
the existing projection writer and proven owner/session fence. Delta pages cannot
hydrate missing foundations. Pending recovery omits ETag across offline/304/write
failure/restart; known empty grants deny without a recovery loop. Old or unsupported
normal metadata invalidates active permission, retaining prior context only for
audit. Final null never renews capture; final receipts precede full cleanup.
Observed revocation/ABA and new sessions/reinstalls invalidate local authority
before recovery; a username, same UUID or fresh Me cannot adopt legacy data.
Offline revocation is observable only after contact, not remote immediate erasure.
This current observation never replaces frozen rules/original authority or changes
immutable events, B17/B33, #287 advisory, GPS/evidence/camera or native qualification.

## Ovitrap lifecycle (#112, B-15)

Field events ovitrap.replace/relocate/remove schema 1 use field_event.sync; see
sync.md for strict payloads, codes and archived catalog/GPS/evidence requirements.
Replacement inserts a new physical client UUID and immutable lineage at the same
SamplingPoint/code. Removal retires a physical identity and frees the point.
Active list/placement occupancy excludes nonvoided outgoing lineage/removals;
status=all retains retired identities, status=voided selects voided source events.
Exact ovitrap ?code= defaults all states unless status is explicit. is_retired is
separate from source-event void status. Replacement capture provenance replaces
placement provenance for a new identity; supply_refs is empty (no inventory exists).

GET /api/v1/relocations/ requires relocation.read and page-number paging. Filters:
code=<proposal UUID>, status=pending|approved|rejected, point=<sampling point UUID>,
ovitrap=<physical UUID>, include_voided=true (default false). Ordering fields are
created_at, event__device_time, ovitrap__sampling_point__code (optional minus);
default -created_at,id. Status derives from appended decisions; B-33 owns their
writer. A proposal never changes approved geometry. Void metadata remains distinct
from decision status; voided proposals are excluded from the default pending queue.

GET /api/v1/ovitraps/{physical UUID}/history/ requires ovitrap.read. It returns the
fixed point code, computed suggest_relocation and chronological lifecycle sources
across physical identities: source event UUID, both timestamps, author, ingest/void
state and void-event reference, original payload/GPS/tokens and applied lifecycle
provenance. Ordinary checks and bags remain behind reading.read and are excluded.
Reading projections expose incident_link for abandoned/removed findings; removal
history exposes the same marker and recovery_state. The marker is an opaque unique
append-only identity for future B-06, not a verified incidents-app FK.

Both endpoints default-deny and enforce organization AND paired center/quadrant
scope; foreign point/ovitrap filters and history references return 404. Organization
comes from membership/session, never URL/body. Web cookie+CSRF and pinned device
bearer policies are inherited. relocation.read is granted once to seeded admin,
supervisor and coordinator; later revocations/custom profiles remain unchanged.
Only GET routes are added; sync state conflicts use per-event codes/safe blocked_by,
not a new HTTP correction route. HTTP validation keeps code/detail/fields (400).

OP03 uses the existing versioned 2 weeks (1..8) / 3 incidents (1..10), counting local
epi weeks and fixed-point incident markers. Suggestions are advisory. Voids require
normalized 10..1000 visible-character text and preserve lifecycle/decision dependents.
No stock compensation exists in this baseline. Quadrant closure writers remain
follow-ups. ADR 120 and backend/ovitraps/lifecycle/
README.md document SQL guards, lock order and the acceptance map.

## Scoped relocation advisory (#287)

GET `/field/ovitrap-advisories/{id}/?at=<RFC3339>` is a narrow DeviceBearer-only
aggregate read. The existing history endpoint still requires `ovitrap.read`. The id is the
physical client UUID; the server resolves its actual same-organization fixed point,
including retained replaced/removed identities. Require BOTH field.bootstrap and
field_event.sync, each paired with that real center AND quadrant in one effective
grant. No grant/default changes or final-upload capability. A cached validator is
never permission; current identity/membership/scope are rechecked before 304.
This policy was chosen by the orchestrator under delegated authority.

`at` is mandatory with an explicit offset/Z, inclusive 2020-01-01 and
exclusive 2100-01-01 UTC. Bad/missing values are 400 validation_error fields.at.
The response has schema_version=1, version, physical_ovitrap_id, point_id, as_of,
state=available|unavailable, unavailable_reason and six result fields:
rule_context, rule_context_version, required_epi_weeks,
observed_closed_house_weeks, incident_count, suggested. Available reason is null.
Unavailable reason is future_cutoff|rule_context_unavailable|
organization_context_unavailable; ALL six result fields are null, never fake zeros.
Unknown application/storage failures propagate, rather than becoming unavailable.

Available rule_context is `{timezone,epi_week,parameters}`. Parameters has exactly
closed_house_weeks_to_relocate and incidents_to_relocate, each the actual selected
`{version_id,value,effective_from}`. Its component hash is not the original event's
full rules_version. Required weeks are N newest-first organization-local ISO/MMWR
labels, including the week containing at; 1<=N<=8. Observed weeks are their distinct
matching subset in the SAME order, at most N labels. Incident count uses nonvoid
OvitrapIncidentLink sources at that fixed point across physical lineage/couriers
with device_time<=at, without an incident week window or general #104 Incident count.
Suggested is the canonical OR of all N closed-house weeks or the configured count.

`as_of` is a source device-time cutoff and effective-rule selection, not the time
the server first knew all facts. Late arrivals, actual reviewed effects and voids
can change later same-at results. Version/ETag hash identity/cutoff and computed
state/content, without request-now churn. A future_cutoff result can become
available solely as the clock reaches at: recompute before 304 and return 200/new
version when state changes. Equal computed state/content retains its version.
Use private,no-cache and Vary:X-Organization, with no public cache or source/GPS/
author/evidence detail. Auth bookkeeping stays outside this bounded business read.

Fresh account locks precede Organization NOWAIT NO KEY UPDATE, then fresh paired
scope and point-filtered facts in one short transaction. No late User/source/
courier locks or external I/O. Contention uses existing retryable 429. No model,
migration, event, producer/feed, geometry or task effect is added.

#138 consumes optional downloaded/dated guidance only under the SAME proved cutoff
and rule context; a new unproved offline cutoff stays unavailable without blocking
capture. This read and Me's display projection do not authorize capture or repair
original source proof. Preserve frozen capture hashes/time/UUID. Hide active cached
guidance on observed scope/owner/session revocation. Fully offline retained data
cannot be immediately remotely erased. No new scheduler/delta promise is made;
explicit revalidation uses the existing request lifecycle. #138/#130 native
qualification and #253 acquisition remain separate.

## Unrecovered removal resolution (#217)

POST /api/v1/ovitrap-removals/{removal UUID}/resolve/ requires removal.resolve.
The UUID is the removal_id retained in physical history, never a physical-trap
UUID or organization selector. Request: {expected_state,outcome,reason}.
expected_state is explicit: unrecovered|recovered|resolved|voided; only a still
unrecovered, unvoided accepted source with no existing resolution can resolve.
Any different expectation, recovered/voided source or double resolution returns
409 removal_state_conflict with no new row. Outcome is recovered_later|written_off;
both require the existing normalized reason minimum (default 10 visible characters,
maximum 1000). No new catalog: archived source choices/labels remain evidence and
may be inactive when the supervisor records the independent resolution.

201 returns {id,removal,outcome,reason,created_by,created_at}. The one-to-one
insert-only row is the audit fact; the original removal/event/incident marker is
untouched. Existing physical history adds effects.resolution (null or the audit
fields); recovery_state remains the original capture's state. Only the resolved
removal stops contributing to has_unresolved_removal. Another unrecovered removal
at the same point still blocks. Actual quadrant closure remains an external B-33
follow-up; no closure or incident endpoint is introduced.

Permission is granted once to seeded admin/supervisor; custom profiles and revoked
grants are retained. Organization AND paired center/quadrant scope apply before
lookup/locking (foreign or out-of-scope=404). State and scope are rechecked inside
the transaction. Source FieldEvent NOWAIT NO KEY UPDATE precedes Organization
NOWAIT NO KEY UPDATE, matching generic void's inherited order; no later account
locks or external I/O. Contention/deferred-FK lock waits/deadlocks roll back and
return 429 removal_in_progress, Retry-After: 1. Resolution is a retained dependent:
later source void uses existing ovitrap_void_blocked with a safe resolution ID.
No new sync event, result code or courier payload is added. See accepted ADR 130.

## Scoped incidents (#104 / B-06)

There is one `/incidents/` facade and the existing `fleet-incident` basename.

Own conversation (#327): `GET /incidents/mine/` (incident.read) is a cursor-paged
(`?cursor=`, newest first) complete list of the caller's own incidents within the
current paired scope: authored by the caller, from the caller's FieldEvent, or a
review-accepted capture of it. Items: `{id, code, type_id, description,
source_event, device_time, server_received_at, created_at, revision, state, severity,
comments: [{id, revision, text, created_at, device_time, source_event_id,
author_is_me, author_display}], last_read_revision, receipts: [{channel:
in_app|email, recipient_role: supervisor|coordinator|terminal|other, outcome:
delivered|read|sent|failed|skipped|failed_final, at}]}`. Receipts come only from
B-07 delivery rows (FieldEventNotification, NotificationRead, last
EmailDeliveryAttempt), never from ingestion or `publication_state`.
`POST /incidents/{id}/read-cursor/` `{last_read_revision}` advances the caller's
cursor to a real comment revision (`unknown_comment` otherwise); a lower value is a
no-op and the answer is the stored value. Non-own incidents are 404.
Unqualified GET and `?kind=fleet` preserve the legacy paged `Incident` schema,
MotorcycleBlockEvent IDs, `motorcycle.read`, filters and ordering. `?kind=reported`
explicitly selects the paged `ReportedIncident` schema and `incident.read`.
OpenAPI represents the response item alternatives with oneOf and documents the
query selector; the legacy object gains no discriminator property. Grant changes
never silently change the selected representation. New detail/POST/actions apply
to reported incidents only. Lists filter state, severity, owner, type_id, center,
quadrant and exact scoped code before paging; ordering is created_at with id ties.

GET/POST `/incident-types/`; PATCH `/incident-types/{id}/` appends a version.
The URL `id` is the stable incident-type CatalogItem UUID; `current_version_id`
is the immutable IncidentTypeVersion UUID. Configure an unconfigured existing
catalog item (including protected Other) with expected_revision=0. POST creates
a regular catalog item plus its first version. PATCH requires the current revision
and retains omitted settings. Code is immutable; Other cannot be renamed, have
its icon changed or be deactivated, and a report of Other requires text.

Type configuration names supervisor_id/coordinator_id (nullable), terminal_id,
positive supervisor_sla_seconds/coordinator_sla_seconds and severity
low|medium|high|critical. Report evidence minimum is 0..100 (default 0); closure
minimum is 1..100 (default 1). Blocker kinds are dispatch|quadrant_closure, default
empty. These are owned holds exposed by a selector, not a new dispatch/closure API.
Duplicate blocker kinds return 400 validation_error with
fields.blocker_kinds code duplicate_blocker_kind before a type version is retained.
No organization gets an invented SLA, terminal roster or automatic data backfill.
Reserved emergency-accident must be critical. The terminal must be an active
same-organization member with actual administrative capabilities plus incident
read/close; each incident rechecks the exact paired scope.

POST `/incidents/` uses the incident.report payload documented in sync.md.
`type_id` is explicitly the **immutable version UUID**, not the catalog item ID.
Typed resource_ref derives scope; otherwise explicit scope is required for web
creation. If both are supplied they must agree, including applicable quadrant.
There is no GPS/home-center inference. Web uses server time for both capture
clocks; field captures retain their original device/server clocks and source.

POST `/incidents/{id}/{comments|reassign|change-severity|close|void}/` requires
expected_revision. Comments use text; reassign uses owner_id (Membership UUID);
change-severity uses severity; close uses reason and evidence_ids; void uses reason.
Close/void normalize the existing 10 visible-character minimum and 1000 maximum.
Evidence must be verified by #102 and bound to this incident or its unique source
event; unbound owned files can bind during the atomic close. Other-case/unfinished
files never certify closure. Close resolves server-selected IDs of this incident's
owned holds only; fleet inspection clearance and RemovalResolution remain separate.
Incident void refuses dependent history/holds (409) rather than deleting them.
Voiding a source retains the linked incident, original ingest status and timeline.

Permissions: incident.read, incident.create (report/comment), incident.reassign
(reassign/severity), incident.close (close/void), incident.manage_type. Current
organization AND each action's paired center/applicable quadrant apply before
lock contention and again in the transaction. Foreign/out-of-scope relations are
404; missing actions and metadata/OPTIONS are default-denied (403).
Stale state/revision/evidence/configuration returns 409 incident_conflict with safe
blocked_by reason/unblocked_by_role/link entries and, for stale decisions, the
entry's current_revision (explicitly typed by IncidentConflictResponse). NOWAIT/deferred lock
contention returns 429 incident_in_progress, Retry-After: 1, rolling back all writes.

Account order precedes Organization NO KEY UPDATE → Incident NO KEY UPDATE → sorted
Upload NO KEY UPDATE. Type configuration uses Organization → Catalog → CatalogItem.
Source void already owns FieldEvent first; it never acquires it below Organization.
System scheduler/publication facts explicitly carry actor_kind=system, null author
and policy_version; human facts require the real author. New migrations enforce
insert-only guards named exactly `<table>_guard`; existing facts are not backfilled.

Escalation skips missing intermediates, advances at server deadlines and terminates
at the active administrative final owner. Severity changes retain the pinned SLA
and deadline; reassign does not reset the clock or move the stage backward. Final
reminders require a rolling hour, not just a new calendar-hour bucket. One catch-up
transition/reminder per invocation prevents bursts after outages or clock rollback.
Configuration guards preserve the latest active type terminal and each open case's
effective terminal, while allowing retired historical owners once no longer needed.

ReportedIncident.publication_state is pending_outbox|outboxed for its latest event.
After commit, concrete IncidentEvent, critical emergency FieldEvent (including
audit-only ReviewItem references) and severe MotorcycleBlockEvent causes publish
deduplicated IncidentNoticeIntent rows. Current scoped supervisor/coordinator and
eligible source/owner recipients are checked individually; named terminal fallback
uses explicit type configuration. Unknown scope/owner remains pending, never global.
Keyset recovery pages advance past pending causes before continuing; no delivered
state, email, push, native screen or notification inbox is claimed. B-07/#49 owns
delivery. Review acceptance is #113; mobile evidence transport remains #246.

## Inventory foundation (#105 / B-08)

GET/POST /supply-types/, /locations/ and /lots/ plus GET/PATCH detail routes use
stable UUID identities, organization-unique codes and immutable version/revision
responses. POST supplies code and explicit data; PATCH requires expected_revision
and appends a snapshot. POST /supply-types/{id}/deactivate/ requires expected_revision,
is idempotent and retains historical types. No PUT/DELETE or balance/status mutation
is registered; unknown operational inputs return 400.

Supplies define label, unit, identity_kind=piece|lot, is_biological/is_chemical,
expiry_required/requires_insecticide_free, descriptive specification and optional
named protocol. Protocol includes explicit shelf_life_seconds/expiry_basis=laid_on,
inclusive temperature/humidity min/max, two ordered nonoverlapping reading_windows
(minute intervals in 0..1440), required_fields and incident_type_id. No biological,
scientific, commercial or protocol values are seeded. Missing configuration is
explicitly nondispatchable; humidity is represented in 0..100 percent.

Locations use actual center_id, optional quadrant_id within that center, kind=
biofactory|warehouse|center, GeoJSON Point, active same-organization owner Membership
and nullable is_insecticide_free. Unknown/false storage safety never implies true.
Biological drafts require species/strain/generation/laid_on/estimated_organism_count
and real provenance/expiry/location. Incomplete proposed quantity/location stay
provisional until admission. Once admitted, quantity/location/piece identities cannot
be overwritten. supply_version_id/protocol_id pins change explicitly; unrelated
detail revisions preserve them. An expiry date means the next local midnight, with
original date/timezone retained. Equality at expiry is expired; supplied protocol
basis/duration bounds explicit expiry. No species lifetime is inferred.

Lot responses include draft|available|blocked, missing_fields, safe blocked_by,
expiry/provenance and stock_url. Both configured slots of the current organization-
local day are required, even before the second slot; no yesterday/grace substitution.
A technical 10,000-piece cap bounds integral Decimal admission/SQL expansion, not
biology. Stock is SUM of immutable signed movements with actual source operations.

GET /locations/{id}/stock/ requires location.read and lot.read for disclosed rows;
page-number paging, lot/supply filters, lot__code/piece_id ordering (optional minus),
stable lot/piece ties. Rows expose quantity/unit, lot/supply/piece and source UUIDs.
GET/POST /lots/{id}/conditions/ requires lot.read/condition.create and appends
{device_time,temperature_c,humidity_pct}. Both clocks and exact evaluated lot,
location/protocol/range/timezone/window are retained. Exact natural-key replay
(organization,lot,device_time) returns the original; changed measurements conflict.
Future capture time is 400. Missing named protocol is unassessed, never normal.

A breached reading retains one owned hold and its new explicit automatic adapter
creates one #104 incident. No fake FieldEvent, borrowed incident.create or delivery
claim. Missing configured type/terminal keeps measurement+hold pending for bounded
recovery. Only its linked incident's verified-evidence close clears that hold;
normal readings and other closes cannot erase it. Incident identity/pending fields
require current incident.read. No Incident -> Lot lock callback is added.

All lists use page-number paging, scoped exact ?code, server search/order. Supply
facets: is_active/is_biological/identity_kind; locations: center/kind/is_insecticide_free;
lots: supply/location/center/status/expiry_from/expiry_before. Supply/location order:
code|created_at; lots also expiry; id resolves ties. Conditions use local_date,
evaluation, device_time_from/device_time_before and device_time ordering. Range ends
are exclusive; no default 'expires soon' threshold. Detail lookup ignores list facets.

Actions default-deny and retain paired center/applicable quadrant scope; foreign/
out-of-scope references are 404, rechecked under the arbiter.
Supply-type/protocol masters are explicitly organization-wide configuration; work
axes do not apply to those known resources. Storage Location/Lot requires an
actual center, with none/empty selected denied there. A missing center/unknown
model never becomes organization-wide by omission. Storage placement authorization
precedes even code-existence lookup. See inventory/README.md for policy sources.
Seed grants once: admin all, warehouse master create/update plus lot/conditions, supervisor reads/
lot writes/conditions, entomologist reads/conditions. supply_type.deactivate is
admin-only by default; custom/revoked/government grants remain unchanged.
Cookie+CSRF/current pinned bearer inherit existing rules, without final-sync
entitlement here. Account locks precede Organization NOWAIT NO KEY UPDATE and
inventory identities; deferred checks share bounded rollback. No I/O in SQL.
400 has fields; 409 inventory_state_conflict has safe blocked_by reasons;
429 inventory_in_progress has Retry-After:1. No sync event/result/localization change.
Real transfer/debit/current-destination authority is #106/#107, not an invented
route/writer here. Details: ../backend/inventory/README.md.

### Inventory read additions (#270)

All new lists use standard count/next/previous/results page-number pagination,
current tenant/action authority and scoped filtering before count/page. Missing
actions return 403; missing/foreign/out-of-scope references share 404. Invalid
query shapes, bounds and values return coded 400 validation_error. No write,
grant, model, default or custody workflow is added.

| GET route                                     | Input and boundary                                                                                                                                                                                                                                                                                                                    | Projection                                                                                                                                                                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| /locations/{id}/movements/                    | Current location.read parent/placement plus lot.read for each real lot; lot/supply/operation UUID, piece=UUID\|none, exact unit, inclusive created_at_from and exclusive created_at_before; ordering=created_at\|lot_code\|quantity, optional minus, default -created_at, id tie. Scoped operation filters never expand foreign legs. | id, operation_id, line_number, lot_id, lot_code, supply_id, location_id, location_code, piece_id, signed Decimal quantity, unit, unit_version_id, source_kind=lot_admission, actual source_id, created_at, nullable created_by User reference. |
| /locations/owner-options/                     | Create: center + quadrant=UUID\|none under location.create. Update: location only under location.update; derive immutable placement. Active actual Center required in both modes. search and ordering=label\|-label, membership UUID tie.                                                                                             | membership_id, label only; full name with username fallback, duplicate eligible labels disambiguated with username.                                                                                                                            |
| /locations/placement-options/                 | Closed create modes: action=location.create\|lot.create + center. Update: lot only, derives lot.update and actual immutable pair; overrides refused. Active Center required. Search actual code, stable kind/code/id ties.                                                                                                            | location.create: kind=quadrant\|center_only, quadrant_id, code. lot modes: kind=location\|center_only_draft, location_id, code, quadrant_id, is_read_only. Admitted lots expose only exact retained readonly Location.                         |
| /supply-types/protocol-incident-type-options/ | No supply: supply_type.create; supply=UUID: supply_type.update on actual org master, even when work axes are none. Search code/label, code/id order.                                                                                                                                                                                  | Active configured latest_types: incident_type_version_id, code, label; version UUID is the accepted ProtocolWrite.incident_type_id. No incident.read or new terminal policy.                                                                   |

Location create maps its choice to center_id/quadrant_id. Lot create maps a real
Location to initial_location_id, deriving quadrant server-side, or sends center_id
only for a center-only draft. LotWrite never accepts quadrant_id. Lot update
choices match its original actual pair; only a center-only draft can clear location.
The existing writer revalidates all choices when saving.

Owner eligibility uses DISTINCT raw scope values with the shared whole-shape
safe_scope/contains normalizer, then a lazy SQL predicate requiring eligible raw
membership scope AND the SAME assigned active same-org location.read Profile's
eligible raw scope, excluding any active same-org government binding. Count/page
follow eligibility. No full membership/user roster or second authorization grammar
is introduced. Final evaluation sees revocations; new raw scopes may wait until
refresh. O(D) distinct scopes/binds can approach N; values are never capped or
broadened. See inventory/README.md for the cost and PostgreSQL verification gate.

Additive Lot.supply_version is the exact pinned Supply projection, including its
protocol; admission_id is the real admission UUID or null. Lot.location_version
is exactly {id,location_id,code,name} from its retained location_version_id or null.
These labels belong to lot.read, even without current location.read; current
Location geometry/owner/safety/stock remains separately authorized. Protocol adds
incident_type={incident_type_version_id,code,label}|null from its exact retained FK.
Location adds owner_label under location.read. Existing fields remain unchanged.

Lot blocked_by accepts supply_type_inactive|lot_expired|protocol_not_configured|
storage_safety_not_configured|insecticide_free_required|condition_slot_missing|
condition_breach, matching current evaluate_lot facts before paging, including
drafts. expiry_from_date/expiry_before_date (YYYY-MM-DD) resolve organization-local
day starts inclusive/exclusive, including DST. They cannot mix with the same-bound
expiry_from/expiry_before instant; inverted resolved bounds are refused. Existing
instant facets/orders/status remain; no implicit expires-soon threshold exists.

## Append-only reviews (#113)

GET /review-items/ uses StandardPagination (count/next/previous/results), kind/code/
decision_state filters, server search and explicit ordering. Each row carries the read-only
decision_state (pending until a terminal decision, then accepted or voided). Detail separates immutable original
source/provenance from current state/evaluation and revision-ordered decisions.
POST {id}/accept/, void/ or open-incident/ requires review_item.decide and
{expected_revision,reason,evidence_ids?}; returns 201 immutable ReviewDecision.
is_terminal/audit_only/decision_state are server-derived/read-only. Source status,
subject/effect receipt/terminal flags are not writable. Stale revisions return
409 review_conflict; unsafe effects 409 review_blocked with blocked_by; contention
uses existing retryable 429. Tenant/actor/current paired scopes are rechecked.

Unknown source scope has a narrow read/audit exception: ONE contributing grant
for that requested permission explicitly has centers=all AND quadrants=all. No
cross-profile union/dimension borrowing or missing-axis inference. Accept stays
blocked. Void under this exception is AUDIT ONLY/nonterminal/pending, with no
source/operational mutation, foreign lookup/labels or unattributable hold clear.

Optional void safety_disposition={inspection_id,attest_safe_now:true} applies only
to NEW/unapplied severe source with exact bound Motorcycle. It also needs current
motorcycle.service_clear, real same-Motorcycle unvoided ServiceRecord inspection
and verified exact ReviewItem evidence. Missing proof retains pending hold with
409 safety_disposition_required. Current administrative attestation uses server
time, never photo/date/performed_at as physical-time proof. Referenced inspection
void is 409 service_has_safety_disposition. Other faults/holds remain intact.

POST /shifts/{id}/approve/ or observe/ needs shift.validate, revision/reason and a
CLOSED frame. It appends audit without changing Shift lifecycle. Every current
source center/quadrant plus Motorcycle context must be covered. Later sources
invalidate approval without deleting history. Cookie CSRF, pinned bearer and
default-deny action mapping remain inherited; no new permission/force-close route.

Review uploads keep one immutable REAL parent. Follow-up Incident is a current
reviewer report at server_now/source_event=None; its review link is audit, never
parent-read authority. The typed history v1 owner appends real CourierChange plus
publication receipt once and filters actual current subjects BEFORE LIMIT/cursor/
bootstrap. See ../backend/reviews/README.md for causal, legacy and safety boundaries.

## Relocation decisions, interventions and quadrant closure (#126)

POST /relocations/{id}/approve/ and reject/ consume {reason, expected_revision} under
relocation.decide. The initial revision is0 and the sole terminal revision is1;
replay/stale state is409, with no second effect. Approval returns the exact authored
PointVersion of the same SamplingPoint/code. Rejection returns the real next-local-day
ScheduledTask link; neither endpoint fabricates a FieldEvent or task assignment.
The unique server decided_at anchor controls discovery, point effective time,
org-local task date and history; created_at remains real insertion audit time.

GET /third-party-interventions/ requires intervention.read and POST requires
intervention.create for every actual block's paired center/quadrant. Filters are
type, block, date_from/date_to overlap; ordering is created_at/date_from/date_to,
with page-number pagination. This UUID-only resource has no ?code filter. Other
requires text, product/source are bounded and nonblank, and date_from <= date_to.
This record conveys no company release authority.

GET /quadrants/{id}/closure/ under quadrant.close reports the exact epoch/revision,
readiness, closure audit and safe blockers. POST close/ consumes expected_revision,
rechecks all blockers atomically and appends one QuadrantClosure. It never retires
points, rewrites source status or silently reopens geography. Live deployed physical
identities, unresolved/unconfirmed removals, active pending relocation/removal
reviews and explicitly owned104 quadrant_closure holds remain authoritative.
The closure DTO exposes epoch/revision/author/time; its immutable internal causal
snapshot/source IDs are not returned by GET or POST. Only exact retirement facts
consumed by readiness become void dependencies, never an inferred old epoch.
Current quadrants producer schema2 includes is_closed/closure_id on quadrant rows
only. Blocks retain six fields. Quadrant resource_version is an opaque content hash;
data.revision remains the geometry revision. Bootstrap and closure/new-epoch upserts
share the same builder. Older retained six-field changes keep their original shape,
without an invented open status; the schema-bound cursor invalidates to a current
bootstrap. Closure publication is atomic with its audit and uses only preplanned
current download recipients.
Hidden causes expose no reference/count; only authorized real causes identify an
unblocking action. An explicit new QuadrantVersion is the existing new-work path.

Preclosure captures first delivered after close enter late_work_after_quadrant_close
review before effects. Only original configuration/scope and retained capture facts
can support acceptance once by the existing113 owner. Captured-at equality or later
uses captured_after_quadrant_close, with0 effects and no retroactive authority.
The single113 history producer advances to schema2 for relocation_proposal; changes
and bootstrap share the same typed shape/current visibility. Its publication receipt
is internal persistence, not delivery. v3 tasks retain real source/owner semantics.
OP03 still counts B15 OvitrapIncidentLink markers at the fixed point, without an
invented time window or general104 Incident authority. Mobile138 advisory work and
native/photo verification are outside this backend issue.

Action permissions remain default deny with paired center/quadrant scope and
foreign404, cookie+CSRF or pinned bearer. Reasons use the shared normalized10-visible
minimum/1000 maximum. Only400 has fields;409 has safe blocked_by, contention429.
See ../backend/geography/decisions/README.md for lock order, raw guards and tests.

## Signed facility transfers (#106 / B-09)

GET `/transfers/` and `/{id}/` require transfer.read. POST the collection needs
transfer.create and `{code,origin_id,destination_id,lines:[{lot_id,piece_id,
unit_version_id,quantity}]}`; piece_id is explicitly nullable. Preparing reserves
and moves0 units. POST `/{id}/dispatch/` needs transfer.dispatch and `{command_id,
expected_revision,signature_upload_id}`. POST `/{id}/receive/` needs transfer.receive
and adds scanned, missing and evidence_ids. Optional dispatch_source_event_id must
name the exact real dispatch FieldEvent, not operation/admission/TransferEvent.
ONE contributing action binding must cover BOTH endpoints and ALL line pairs.

Scans are a closed kind union: expected `{scan_id,line_id,quantity}`;
identified_extra `{scan_id,lot_id,piece_id,unit_version_id,quantity}`;
unidentified_extra `{scan_id,unidentified_code,quantity}`. Quantity is exact finite
positive Decimal20/6; a piece is counted once, with duplicate feedback. Server
reconciliation bounds actual credits. An identified extra remains an uncredited
DiscrepancyLine without a TransferHold over expected or already-accounted stock, and a
separate actual signed correction receipt closes it with no second credit. Missing retains
its hold; all unrelated holds remain mandatory safety blockers.
An unidentified_extra is observation only (#454, decision 5): it adds optional `note`
(max 500), `evidence_ids` (photos, a subset of the receipt evidence_ids) and
`replaced_by_line_id` (a manifest line that was also scanned: the unknown scan was
corrected by scanning the right label). Without `replaced_by_line_id` the `note` is
required (400 `required`). It lives in the receive manifest `observations[]`, never creates a
DiscrepancyLine or TransferHold and never blocks later receipts; its author is the event
`created_by`. A `replaced_by_line_id` that is not a manifest line, or whose line was not
also scanned, is 409 `transfer_scan_conflict`.
Receive also accepts optional `condition_readings[]` `{lot_id,device_time,temperature_c,
humidity_pct}` (max 2000, lots of the manifest only): the receiving place records them
at the destination inside the same transaction, before the safety check, and the signed
manifest keeps them. A biological lot without both daily slots is refused with the existing
`condition_slot_missing`. `POST /lots/{id}/conditions/` with an explicit `location_id` now
needs current positive custody of the lot at that place, otherwise 409
`condition_lot_not_arrived`.
Missing asserts `{line_id,quantity,evidence_ids:[photo UUIDs]}` with verified per-line
photo coverage. Independently owned verified signatures are disjoint from photos.
The literal unidentified code is stored ONLY in the receive manifest of an authorized real
Transfer, with no resource FK, foreign lookup or credit.

GET `/discrepancies/` and `/{id}/` require discrepancy.read. POST `/{id}/close/`
needs discrepancy.close and `{reason,evidence_ids,expected_revision,resolution:
{outcomes:[...]}}`. Initial revision is0. Each closed outcome has line_id/quantity:
ack_missing; recover_dest/return_origin with exact dispatch_event_id, receipt_event_id
and NEW signature_upload_id; or reference_signed_correction with real
correction_transfer_id/receipt_event_id. The whole exact quantity partition must
resolve every line. Recovery/return also require current receive and P at the
credited site. Reference creates no second credit. No caller-selected stock delta,
location or new required close command_id exists; the server returns its actual
immutable resolution event/command UUID.

Writes return exact TransferEvent201, or200 original replay, with manifest/hash,
both clocks and true nullable operation/discrepancy UUIDs. Fresh full action/scope
precedes replay, which precedes CAS/state/evidence reconsumption. Changed UUID
reuse is409; later transitions never replace an old write response with latest.
Failed current safety/evidence creates0 event/stock/hold/success receipts. No auto-
POST or fake FieldEvent is used to retain an HTTP intent.

Transfer filters: state/origin/destination/lot/created_at_from inclusive and
created_at_before exclusive. Discrepancy filters: status/transfer/lot/same range.
Scoped exact code/search and ordering code|created_at have stable UUID ties and
page-number pagination. Related authority precedes count/page. Missing action403;
unknown/foreign/out-of-scope404; malformed fields/range400; safe state/CAS/safety
409 inventory_state_conflict; contention429 inventory_in_progress/Retry-After1.
blocked_by reasons include transfer_revision_conflict, transfer_command_conflict,
transfer_state_conflict, transfer_insufficient_stock, transfer_evidence_required
and storage_context_required; no hidden counterpart IDs/labels are disclosed.

Lot GET adds custody_location=UUID and safety_location_id. Default remains legacy
admission visibility/initial safety; explicit context needs positive real current
custody and lot.read there. A custody-only detail with omitted context gets safe409
AFTER authorization; unknown/foreign/no-positive remains404. Historical location
filter grants nothing. Original private actor is redacted. Scoped movement history
remains at balance0, with source_transfer=null without whole transfer.read.

Conditions POST adds explicit `{location_id,device_time,temperature_c,humidity_pct}`
beside the separately named legacy105 omitted-location adapter. Results retain
capture_mode/capture_location_id and exact LocationVersion; GET adds location_id
with captured-location scope before page. condition.create permits B measurement
at0 stock, proving no custody. A readings cannot certify B. Every stock phase uses
the shared global type/expiry/protocol/holds plus this site's storage/day windows.
Null Lot.protocol never inherits nested SupplyTypeVersion protocol.

HTTP evidence has the fifth transfer_event parent; sync retains actual FieldEvent
primary parent. See ../backend/inventory/transfers/README.md for locks, mandatory
phase safety, source/review/history, exact resolution proofs and SQL test ownership.

### Transfer preparation and manifest labels (#337)

Preparation reads use the **target action's** current complete paired authority,
never `location.read`, `lot.read` or a combination of separate endpoint grants.
They expose only the active organization. UUIDs are retained wire identities;
operators choose human location, lot and existing physical-unit labels.

| Method and path                         | Authority and query                                                                                               | Result                                                                                                                                                                                                                |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /transfers/preparation-locations/` | `action=create\|dispatch` (default `create`), optional `counterpart` Location UUID, `search`, `page`, `page_size` | Real location `id`, `code`, `name`, immutable `version_id` and `revision`. One contributing action binding must cover the location and a distinct counterpart; when supplied, that exact counterpart must be covered. |
| `GET /transfers/preparation-stock/`     | Same `action`, required `origin` and `destination` Location UUIDs, `search`, `page`, `page_size`                  | Exact lot/piece/unit identities, human labels, immutable lot/location pins, available decimal quantity and `blocked_by: [{code, params}]`.                                                                            |
| `GET /transfers/{id}/resolve-code/`     | Current `transfer.receive` over the whole manifest, required literal `code` and `expected_revision`               | `status=expected\|ambiguous\|unknown`, current `revision` and expected-line `matches`. An ambiguous result requires an explicit operator choice.                                                                      |

Both choice collections use the standard bounded page-number envelope. Scope is
applied before search, count and page. Availability uses the existing signed stock
ledger minus active uncredited reservations for the **exact** lot, piece and unit
version at the selected origin. Safety blockers come from the canonical inventory
policy and current destination requirements. All three GETs refresh current action
scope without taking actor or Organization row locks. They do not return lock-contention
`429` or block dispatch. Stock is projected in one SQL statement; safety and location
metadata may reflect an adjacent committed state. Reading availability neither reserves
stock nor authorizes custody; dispatch revalidates availability, scope and safety
atomically under the existing shared Organization arbiter. Writer contention retains
bounded `429`.

The resolver searches only the already authorized manifest. It reuses existing
`wbf:1` label parsers and exact human codes, without a global foreign-resource
lookup or a new QR grammar. A parsed typed QR resolves only by its typed identity,
before any textual code comparison; a plain short code resolves by code. Lot QR
resolution also covers lines without a Piece. A Piece has a human physical code only when its actual
EggPaddle owns one; no generic Piece code is fabricated. Unknown and foreign codes
return the same empty `unknown` result. They can become only the existing
`unidentified_extra` observation (no discrepancy) when the operator submits a receipt.
A stale expected revision uses the existing `transfer_revision_conflict` blocker.

Transfer and event projections add human immutable manifest identities and
retained source lifecycle independently of the operational phase, including typed
`source_lifecycles` for captured sources that produced no operational event. An original
`in_review` source remains an ingest fact after a canonical effective receipt;
voided source facts remain visible as voided without inferring void from balances
or adding an HTTP void command. A terminal review `void` counts even if it never
materialized an operational event. Source void reasons retain their code and free
text, plus nullable organization catalog `void_reason_label_es` / `void_reason_label_en`
data for localized display without a separate catalog permission. Empty English
labels fall back to Spanish; absent catalog items fall back to the retained code.
Signed manifests, hashes and command/retry bodies
are unchanged. The generated schema is the exact field reference.

## Laboratory reception and authoritative counts (#114)

All paths retain the existing /api/v1 prefix and inherited current session/bearer,
organization and CSRF boundaries. UUID identities are not human codes or grants.
Unknown, foreign and action-invisible Bag codes/references return the same 404.
Unknown scans create NO command, receipt, Reading, Bag, FieldEvent, incident,
attachment or count. One action-granting binding must cover the actual center AND
quadrant after current membership intersection. GET never creates discrepancies.

| Method / path                                                          | Current action and behavior                                                                                                                                                                                                                |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| POST /bags/receive/                                                    | bag.receive; {code,command_id}; exact real Bag receipt, or retained no-reading discrepancy/configuration gate.                                                                                                                             |
| POST /readings/{id}/receive/                                           | bag.receive; {command_id}; real no-paddle Reading only, receipt.bag_id=null; no count queue entry.                                                                                                                                         |
| POST /bags/{id}/mark-missing/                                          | bag.receive; {command_id,reason}; explicit real expected unreceived paddle observation, not a guessed delivery.                                                                                                                            |
| GET /lab-receptions/                                                   | bag.receive; scoped paginated physical receipt observations.                                                                                                                                                                               |
| GET /lab-reception-discrepancies/[{id}/]                               | bag.receive; real cause, exact source proof, incident_id or explicit configuration_pending. Case details require their own current incident.read.                                                                                          |
| GET /egg-counts/queue/                                                 | egg_count.create; current effective received paddles with no current result, scope/filter before order/page.                                                                                                                               |
| POST /bags/{id}/counts/                                                | egg_count.create; {command_id,value,expected_revision=0,confirmed_implausible=false,viable_eggs?,total_examined?,method_version?,queue_context?}; 201 count/next_bag/queue_snapshot.                                                       |
| POST /bags/{id}/rejections/                                            | lab_rejection.create AND paired field.upload; {command_id,expected_revision=0,method_version,reason,evidence_ids,queue_context?}; real verified evidence and method required.                                                              |
| GET /egg-counts/[{id}/], /lab-rejections/[{id}/]                       | egg_count.read; immutable results plus exact method/source/rule/author pins and current revision/void state. include_voided=false remains default.                                                                                         |
| GET /egg-counts/{id}/void-context/, /lab-rejections/{id}/void-context/ | egg_count.void; minimal exact target/revision/value or rejection reason/method/evidence/dependent facts, without broad list/history/queue access.                                                                                          |
| POST /egg-counts/{id}/void/, /lab-rejections/{id}/void/                | egg_count.void; command_id,expected_revision,reason_code,reason, optional closed count/rejection replacement with no target override. Replacement also requires same-pair create authority; rejection also requires its own create/upload. |
| GET /lab-reception-incident-policy/                                    | incident.manage_type; revision, nullable policy and explicit configuration availability.                                                                                                                                                   |
| POST /lab-reception-incident-policy/versions/                          | incident.manage_type; expected_revision plus missing_type_version and no_reading_type_version. Exact same-org current type versions, real terminal/chain, zero report photos, no invented blockers; stale publication is 409.              |
| GET/POST /lab-methods/                                                 | lab_method.read/manage; named immutable method configuration. No procedure or operational approval is seeded.                                                                                                                              |
| GET/POST /lab-methods/{id}/versions/                                   | lab_method.read/manage; exact effective procedure/reference versions with CAS and current availability.                                                                                                                                    |
| POST /lab-methods/{id}/versions/{version}/verify/ or withdraw/         | lab_method.verify; expected_revision and explicit reference; retained decision against that exact content hash.                                                                                                                            |
| GET /recount-requests/                                                 | egg_count.read; real pending/superseded first-counter/cause facts; no execution/adjudication/reuse action.                                                                                                                                 |

Legacy Bag/Reading fields, reading.read, status=active|voided|all, exact code and
point/week filters remain. Additive Lab projections require current corresponding
Lab authority; Bag lab_status filtering also requires bag.receive. New Lab pages
support applicable real center/quadrant/point/week/code, author/method, QA state,
created_from/created_before and ordering. Queue context is a closed allowlist of
center/quadrant/point/week/code and created_at/code ascending/descending, not an org
selector or grant. Pagination uses StandardPagination and stable id ties.

value and examined/viable inputs are strict nonnegative integers <=2**53-1, never
Boolean, fractional, string or unavailable-zero coercions. OP06 defaults to 1000,
bounds 100..10000. Larger observations require explicit confirmation AND a durable
independent request. Positive count against original has_eggs=false has its own
cause. Lagged/index-excluded effective paddles remain countable. Simple counts need
no method. Viability/rejection require an exact current named verified procedure.
Store viable/examined integers and Decimal6 100*viable/examined; zero examined is
null+zero_examined, unrequested is null+not_requested. No examined<=value inference.
A result's method projection is its exact historical FK, never latest config.

A command UUID identifies one actor/action/target/canonical payload. Under current
identity and ALL original response-subject authority, replay returns its immutable
committed result BEFORE current method/catalog/source/CAS checks. It preserves the
original next_bag and queue as_of/context after unrelated queue activity. The next
candidate is not reserved. A changed input uses a new UUID; another actor sees no
cached body. Do not auto-post/retry an ambiguous write or advance on 409/429. Domain
conflict results can be durable; invalid/foreign/unauthorized inputs create none.

400 field errors cover structural/reason validation. Coded 409 gates include
already_received, no_reading, lab_state_conflict, lab_command_conflict,
lab_configuration_unavailable, lab_method_unverified, lab_confirmation_required,
lab_evidence_required and lab_recount_dependency. Reception conflicts can carry the
real discrepancy_id and nullable incident_id; pending configuration is never a
claimed incident. Known contention is 429 lab_in_progress with Retry-After.

Void always resolves a current canonical reason code and retains a normalized note
of 10 visible..1000 stored characters, including non-Other codes. Original attempts,
evidence and authors remain. Same-Bag replacements use one revision transaction;
pending requests retain supersession/carried obligation or block with 409. Source
void preserves audit and refuses active results through the existing ovitrap hook
and exact deferred Lab constraint. The hook maps that SQL marker outside its
failed savepoint, restores DEFERRED explicitly after success, and leaves all other
guards/errors untouched. No query runs in an aborted transaction.

OP05 creates actual immediate causes and deterministic closed LOCAL-day draws:
ceil(N*rate/100), minimum one for nonempty N; default rate 5, bounds 1..20. Retain real
members/selection, rule versions, timezone/UTC interval and configuration/hash proof.
Recovery/supplements are idempotent and retain earlier facts. #115 owns independent
execution, blind adjudication and paddle reuse. A technical configuration record or
synthetic fixture is not biological certification. No Lab client screen is delivered.

## Community aggregates (B34 / #127)

`zone_id` is the actual `geography.Block` UUID, with a retained BlockVersion;
it is not a new Zone or a multi-area attendance attribution. Current action and
the complete center/quadrant pair must be covered by one contributing grant.
Organization/author/status/source/clocks remain server-owned.

- `GET /community-activities/`: page-number `{count,next,previous,results,totals}`.
  Filters are exact `code`, `zone_id`, `center`, `quadrant`, CatalogItem `type_id`,
  `date_from` (inclusive), `date_before` (exclusive), `include_voided` (default false).
  Allowlisted ordering is activity_date/created_at/code/attendance/id with stable id
  ties. All filters/scope apply before paging. `count` covers display rows, while
  `totals.active_activity_count` and exact digit-string `totals.attendance` cover
  every active matching observation, including matches outside the visible page.
  These are attendance observations, never unique residents or notice quantities.
- `GET /community-activities/{id}/`: current authorized record, immutable captured
  type/Block context and lifecycle events. The related reported Incident id/code/
  state is independently checked with current incident.read and becomes null when
  unavailable. Activity read never grants Incident reads or private evidence bytes.
- `POST /community-activities/`: closed body
  `{command_id,type_id,zone_id,attendance,agreements,other_text?,incident_id?}`.
  Type is a real active item of community-activity-type. Other needs visible text;
  a linked Incident needs nonidentifying agreements and the exact same real pair.
  Attendance is an explicit integer0..2**53−1, rejecting bool/floats/numeric strings.
  Wording is bounded/normalized text; arbitrary prose is not certified PII-free.
  No resident/phone/address/list fields, routine evidence or new upload parent exist.
- `POST /community-activities/{id}/void/`: closed
  `{command_id,expected_revision:1,reason_code,reason}`; current read+void authority,
  normalized reason10 visible minimum/1000 maximum and real reason catalog. Append
  terminal revision2, preserving the original activity, Incident/link and holds.
- `GET /community-activities/zone-options/?action=read|create`: minimal scoped Block
  and actual parent identities/codes with page/page_size, optional center/quadrant/
  code search. It requires that target action, never broad center/role/geography read.

Cookie+CSRF writes return a minimal immutable receipt containing actual activity,
event and command UUIDs, code, revision and original server_received_at. Current
records/totals are GET data, never appended dynamically to an old receipt. An exact
same-actor/body/target/origin retry rechecks current authority and returns that
receipt. HTTP/field origin reuse or changed commands conflict with no conversion,
reparenting or automatic retry. Unknown/foreign/hidden references are404; malformed
closed inputs are400; stale/unsafe command state is409 with safe blocked_by.

Web capture date uses its first server instant and freshly locked organization
timezone. Field capture keeps actual device and receipt clocks and retained original
type/Block/time/authority facts. Only real source-backed activities publish one
aggregate history branch to the original real courier. No private wording or Incident
identities enter that branch; HTTP-only rows do not invent a FieldEvent or recipient.
No client Community screen/cache/native qualification is delivered here.

## Courier supplies and material disposal (#107)

All routes use /api/v1/, current membership-derived organization and session/CSRF
for web commands. Field captures use the existing pinned DeviceBearer sync entry.
No organization input, role-name authorization or advisory can grant custody.
Per action, ONE contributing grant must cover the complete paired center/quadrant
vector of real origin, persisted work points and return destinations. Courier
receive/reconcile also require self ownership; ordinary current field_event.sync
is checked independently. Unknown, foreign and inaccessible identities are opaque 404. Lists scope before filters/count/order/page. Denied empty vectors reveal no
schedule metadata; legitimately center-only authorized empty suggestions are valid.

GET/POST courier-assignments/ and GET/PATCH courier-assignments/{id}/ expose plans.
Create requires command_id, courier_id, origin_id, date, optional shift_id, and
nonempty lines of {id,lot_id,piece_id:null|UUID,unit_version_id,quantity}. PATCH
requires command_id, expected_revision and complete replacement lines. Planning
creates no reservation or movement. Replay binds create/revise mode, exact target
and canonical input, returns the immutable written version and rechecks current
authority. Same command with different mode/target/content conflicts.

GET courier-assignments/suggestion/?date=YYYY-MM-DD&courier=UUID uses real published
due tasks, actual owner revisions and rule pins. No published schedule returns
unavailable, missing authored mappings returns unconfigured; assessed can be empty.
Only material aggregates and configuration availability are public; contributing
task, ownership and rule identifiers remain private. The query requires date;
its only optional facet is courier (omission selects the authenticated user).
No guessed daily-target allocation or write occurs. Supply-type transit-policies/
and material-mappings/ GET/POST publish immutable named configuration, with
expected_revision (zero initially). Existing supply_type.update owns publication.
Transit mode is manual_evidence_review, with real photo proof; no recipe is seeded.

POST inventory-intents/ prepares a concrete immutable evidence parent, with
command_id, kind, expected_revision and evidence:[{upload_id,role}]. It has ZERO
operational effects. Six closed kinds: assignment_release (assignment_id),
release_cancel (release_id, reason_code, reason), return_accept (declaration_id,
quantity), reconcile_justify (reconciliation_id, discrepancy_id, reason_code,
reason), lot_write_off (lot_id, location_id, piece_id, unit_version_id, quantity,
owner_id, date, reason_code, reason), bag_disposal (bag_id, owner_id, date,
reason_code, reason). GET inventory-intents/{id}/ returns its immutable prepared
body and nullable exact saved execution. Declare file UUID/role before B04 bytes,
then finalize to target {kind:inventory_intent,id:UUID}; there is one real resolver.
Signature/RPBI are actual verified files, not client flags or URLs. No upload grant
is implied by domain access; retained private downloads use current necessary
domain authority, independently of field.upload.

Execution bodies are {intent_id}: POST courier-assignments/{id}/release/ or
release-cancellations/, reconciliations/{id}/returns/accept/ or justify/, and
write-offs/. Replays reauthorize before returning the saved original response,
not latest state; mismatched endpoint/target is concealed. Release reserves only
the proven actual origin stock; shared availability is signed Location balance
minus active uncredited reservations, also honored by facility transfers. Receipt
debits origin and credits an Assignment custodian. A return declaration grants no
stock; separate signed warehouse acceptance atomically debits custody and credits
the real destination, without imposing dispatch eligibility on unsafe returns.
Decimal quantities use the pinned declared unit; Piece identity is indivisible.

GET reconciliations/ and {id}/ retain versioned frames Q,R,U,T,S,D, with
D=R-U-T-S and separate delivery variance Q-R. Missing R is null; a signed zero
is zero. One discrepancy per reconciliation retains its original facts;
justification appends against the exact current frame and creates no stock.
Differences never block an otherwise valid shift.close. Its real saved frame is
projected to supplies; late effective supply sources, their voids and actual
acceptance/justification invalidate an existing
closed-shift approval through its sole history publisher, without reopening it.

GET write-offs/ and {id}/?kind=lot|bag expose distinct typed immutable facts.
Lot loss cannot exceed unreserved on-hand quantity; biological loss requires
finished RPBI evidence. Bag disposal is one whole real Bag/Reading/source, never
an inferred egg quantity. It requires actual receipt/result and a current closed
local-day unselected draw proof with no unresolved recount; missing/stale/open QA
is unavailable, never clearance. Disposal preserves original scientific and source
audit. Future #115 obligations remain material_unavailable. Only a proved
historical count replacement may use measurement_kind=data_correction on the
actual predecessor; omitted/physical_measurement retains the exact legacy command
shape/hash/replay. No first count, rejection or new physical measurement is allowed
after disposal. No material restoration or QA/recount completion is implied.

Assignment and reconciliation lists intersect date, center, courier, assignment,
created_at_from and created_at_before. Write-off lists instead support date,
center, created_at_from, created_at_before and kind; neither courier nor assignment
is a write-off facet. List ordering is created_at or -created_at with UUID tie
break and ordinary page/page_size. Repeated recognized facets are invalid.
All B10 reasoned corrections require the common normalized catalog reason plus
at least10 visible and at most1000 stored characters for EVERY code. This extra
feature rule does not alter the common Other-only requirement. Validation uses
400 fields; state conflicts use409 inventory_state_conflict with safe blocked_by;
real TRY contention uses429 inventory_in_progress/Retry-After. No partial effects.

Location movements retain signed quantity, source_kind and source_id. Optional
nullable source_supply adds only real typed kind/id/assignment/source-event UUIDs
under current complete supply authority; null without private supply read context.
It grants no actor PII and leaves source_transfer unchanged. Page-level relation
lookup/prefetch avoids one metadata query per movement or Assignment.

### Offline supply metadata: supplies2 (#332)

The `supplies` bundle producer advances 1 → 2. Each `SupplyBundleLine` (bootstrap row
and `supplies` change payload) adds, from real source records only:

| Field                | Source                                                                                                                          | Missing   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `lot_code`           | `Lot.code` of the line's lot                                                                                                    | null      |
| `supply_name`        | label of the lot's current `LotVersion.supply_version`                                                                          | null      |
| `unit_version_label` | label of the line's declared `unit_version_id`                                                                                  | null      |
| `expiry_date`        | current `LotVersion.expiry_date`, else the last valid local day of `expires_at` in the lot's captured time zone                 | null      |
| `expiry_state`       | `known` (date present), `not_applicable` (supply version explicitly `expiry_required=false` and not biological), else `unknown` | `unknown` |

`unknown` is never a dispatch clearance and never reads as "does not expire". The
optional `name` stays for older clients. No stock, remaining quantity or packaging
conversion is derived from the plan quantity. Isolation is unchanged: the same
own-courier, organization and whole paired-scope assignment filter selects the rows,
and metadata exists only on those rows. The producer version is part of
`scope_revision` and the bootstrap ETag, so a supplies1 cursor gets 400
`invalid_cursor` and a supplies1 ETag gets a full 200 body: the phone re-bootstraps
and commits the new rows with the cursor atomically. The mobile store additionally
requires its `supplies2` readiness marker, so rows an older app saved without the
fields stay unreadable until that full bootstrap, even under a still-valid ETag.
Metadata is a snapshot at publication: a later lot revision appears with the next
bootstrap or supplies change for that assignment.

### Allocation follow-ups (W15-W17, W39; #357)

Piece identity already belongs to the allocation and lot-write-off commands:
`piece_id` identifies one real Piece and its quantity is exactly one. The web
selects identities from the existing paginated Location stock read; lot admission
quantity is never treated as current availability. Stock reads now expose the
actual `unit_version_id` and accept an exact `piece_id` filter. Selection retains
that custody unit rather than substituting the Lot's current supply version.
Availability is rechecked under
the existing inventory arbiter when a release or write-off executes. A competing
reservation returns the existing coded `409 inventory_state_conflict`; clients
retain the draft and selection so the person can review and retry.

**Owner default:** planning does not reserve pieces. Multiple drafts can select
the same piece; only release reserves it. Revising a released assignment excludes
that assignment's own reservations from the availability check, while reservations
held by other assignments still block it. `supply_insufficient_stock` blockers
carry `params` with the actual `line_id`, `lot_id` and nullable `piece_id` when
there is an assignment line, so the web can mark it and name the affected material.
The web keeps the reviewed `expected_revision` after a 409. An inline notice lists
server changes; only choosing to keep the local draft or load the saved version
adopts the refreshed revision. A background read never authorizes an overwrite.

**Documented defaults:** a write-off correction appends an immutable void fact
with the actual author and a required catalog reason plus normalized note; it never
edits or deletes the original. A lot correction compensates its exact stock debit
through the same ledger. A Bag correction changes the displayed audit state only:
it does not restore physical material or remove the original disposal's
`material_unavailable` protection. There is no undo of disposal or QA clearance.

Courier reconciliation uses `SupplyDiscrepancy`, which is distinct from a facility
transfer `Discrepancy`. The documented code default is `SD-` followed by the full
immutable discrepancy UUID in hexadecimal: it is collision-free and requires no
backfill or mutation of historical cases. `discrepancy_code` accompanies the
existing nullable `discrepancy_id` in reconciliation reads. Its code resolves at
the W14 web route
`/inventory/discrepancies/<code>` through an independently authorized read of the
real reconciliation case. No Transfer, receipt or discrepancy identity is
fabricated. Closed cases remain readable; the existing transfer collection and
resolution workflow retain their contract.

The additive `discrepancy_code` field is optional and nullable in OpenAPI so
existing retained mobile projections remain valid generated-client values. New
reconciliation reads always populate it with the actual code or null; clients
without it keep their existing behavior, and the web explains the unavailable link.

`POST /write-offs/{id}/void/?kind=lot|bag` takes
`{command_id, reason_code, reason}`. The `kind` query parameter is required and
accepts only `lot` or `bag`; list filters are not part of this POST contract.
A lot identifier requested with `kind=bag` is an opaque 404.
The existing `inventory.write_off` and
`bag.dispose` permissions apply to their respective real source and current full
scope. A retry with the same command and canonical body returns the same retained correction;
a second correction cannot compensate the same write-off twice. A required reason
never substitutes for current authority. `GET /write-offs/` accepts
`include_voided=false` by default; explicit inclusion does not expand scope.
Read projections expose `is_voided`, `voided_at`, `voided_by`, `voided_by_name`,
`void_reason_code` and `void_reason`, leaving original reason/author facts intact.
The confirmation explains the consequence: a lot's quantity returns to the
original location's stock; a Bag correction changes only the record and leaves
the Bag disposed.

`GET /supply-discrepancies/` and `/{id}/` expose the actual reconciliation case
under `inventory.reconcile`. Exact `code`, status, ordinary page/page_size and
stable server ordering resolve the record without disclosing another
organization's case. The W14 code URL is read-only for this source; justification
continues through the existing exact-frame reconciliation command.

Migrations 0015/0016 add only the missing immutable void fact and its concrete
stock-operation source. The unique execution and organization/command constraints
prevent double correction/replay aliasing; the unique nullable stock-operation
link allows only one exact inverse operation. Its index is built concurrently.
Deferred SQL guards preserve source, organization, author, reason and inverse-leg
integrity. Metadata DDL uses a transaction-local two-second lock timeout; existing
stock-source checks and foreign keys are validated outside the metadata transaction.

## Independent laboratory observations and physical paddles (#115)

The existing first-count, immutable CommandResult, source and daily sampling
contracts remain. Independent attempts are separate facts, never additional
first-pass population. All commands use the existing org/command UUID and exact
structural hash/CAS kernel. Current actor and EVERY saved response subject are
reauthorized before replay; replay retains its original body/next snapshot before
current method/material/CAS checks. A changed intent uses a fresh UUID.

| Route                                          | Current authority and closed contract                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /lab-qa-policy/                            | lab_method.read; singleton revision, nullable exact policy and explicit QA/reuse configuration availability.                                                                                                                                                                                                                                                  |
| POST /lab-qa-policy/versions/                  | lab_method.manage; expected_revision, absolute_tolerance (0..2**53-1, default10), relative_per_100 (0..100, default10), qa_method_version and reuse_method_version UUID or null. New capabilities default false; no procedure/verification seed.                                                                                                              |
| GET /recounts/                                 | recount.create or recount.adjudicate on the actual pair. Optional center, quadrant, exact Bag code, state; ordering=created_at or -created_at, id tie, page/page_size. Return only request/Bag/Reading identity, nonnumeric state and expected_revision/expected_result_revision.                                                                             |
| POST /recounts/{id}/claim/                     | recount.create; command_id, expected_revision, role=second or third. Claims the authenticated actor only. Third additionally requires current recount.adjudicate and a real above-tolerance second observation.                                                                                                                                               |
| POST /bags/{id}/recount/                       | recount.create; command_id, request_id, expected_revision, expected_result_revision, strict integer value, confirmed_implausible(default false), required method_version. Optional viable_eggs/total_examined are a complete measured tuple with a real viability-capable verified method.                                                                    |
| POST /recounts/{id}/adjudicate/                | command_id, both expected revisions, final_attempt_id of the actual first/second/third candidate, reason_code and reason. Below tolerance the completing second uses create or another current adjudicator uses adjudicate. Above tolerance the distinct actual third needs create+adjudicate and its committed observation.                                  |
| POST /recounts/{id}/independence-attestations/ | Current adjudicate+egg_count.read, attester distinct from first author and target; command_id, both expected revisions, counter_id, role, external_reference UUID, reason_code, reason. Only a legacy-unproven exact frame may be assessed. Target second needs create; third needs create+adjudicate. No directory grant or claim on somebody else's behalf. |
| GET /egg-paddles/                              | egg_paddle.reuse on one complete actual physical vector. Optional exact code, ordering=created_at or -created_at, stable id, page/page_size.                                                                                                                                                                                                                  |
| POST /egg-paddles/                             | egg_paddle.reuse and independent field.upload; command_id, code, piece_id, source_movement_id, location_id, nonempty evidence_ids. Source must prove actual positive same-Piece custody and a forward physical observation.                                                                                                                                   |
| POST /egg-paddles/{id}/bindings/               | Same physical/evidence actions; command_id, expected_revision, bag_id, issue_movement_id, evidence_ids. Actual issued receipt/debit for this check or its genuine historical placement, after registration; no inferred current/latest placement or paddle-type adoption.                                                                                     |
| GET /egg-paddles/{id}/reuses/                  | Current whole physical-vector reuse authority, ordering/page/page_size; retained real stock receipt IDs.                                                                                                                                                                                                                                                      |
| POST /egg-paddles/{id}/reuses/                 | Reuse+field.upload+inventory.reconcile each on its whole real vector; command_id, expected_revision, binding_id, expected_result_revision, expected_qa_revision, destination_location_id, source_movement_id, washed_at, dried_at, method_version, evidence_ids. No client quantity, clearance flag or stock-authority Boolean.                               |

The exact strict comparison is abs(first-second) > max(absolute tolerance,
relative_per_100 * first /100), without rounding. A mandatory third is a distinct
human with a genuine observation; final selection cannot invent or average a value.
All reasoned selections/assessments retain canonical reasons and normalized notes
of at least10 visible and at most1000 stored characters for EVERY code.

The existing COUNT_READ `GET /recount-requests/` DTO adds nullable independent_qa:
current first/result and QA revisions, at most three real typed candidates
(candidate_kind=first/second/third, id, observation/measured facts and exact method
pin), plus the genuine current-frame resolution. It uses the SAME blind filter
and publication receipt before count/page; no candidates or derived identifiers
are available to a blind reader. Prefetch is bounded to those actual candidates
and one current resolution, not an unlimited revision archive. This lets an
authorized completing reader select a public genuine candidate without a new
directory, endpoint or grant. UUIDs are not assumed unique across tables;
ambiguous selection conflicts rather than guessing the candidate type.

Blindness is central across result/detail, void-context, cause/read projections,
Bag.lab, lab_status facets, history bootstrap/changes and saved response delivery.
Potential independent actors cannot read the first number or its inferred state
until their own independent observation commits. Hidden numeric rows are removed
before filters/count/order/page/LIMIT. A hidden Bag.lab is null, and that Bag is
excluded before a lab_status facet, including empty-page inference. Field/receipt
facts retain their original authorization. Legitimate numeric or derived-state
delivery records a minimal immutable actual actor/count/surface receipt even
without a current recount grant. Later grants do not erase exposure or authorship.

A forward boundary is written only at completion of a genuinely new first count.
Replay, replacement, correction, dates and empty tables cannot certify legacy
blindness. A legacy assessment is an external operational declaration, not proof
of knowledge outside the system. It pins exact first/result/request/target/role/
context/cause/actor authority; supersession, frame change, completion or actual
disclosure invalidates it. It never overrides a disclosure or grants authority.

Reuse needs a genuinely negative current selected result, real current closed-day
sample/member/population/rules/timezone and every active QA obligation resolved.
No obligation or missing frame is not clearance. Named current verified QA and
treatment procedures, actual verified evidence, aware wash<=dry<=server_now and
the configured max_paddle_reuses0..2 are required. No biological recipe is supplied.
Consumed material yields one PaddleStockReturn and exactly one same-Piece/lot/unit
credit for its exact debit/cycle. Positive custody instead retains the real
return_accept credit and creates zero new operations. Movement source_kind adds
paddle_return with the actual return UUID; source_supply/source_transfer remain null.
No SupplyUse is reversed and no fake return/reconciliation/source is manufactured.

Late real selection/correction after treatment remains awaiting_material and
blocks further physical cycles; it cannot fabricate a post-wash observation,
erase QA, restore material or rewrite the earlier stock receipt. Dependency voids
preserve authentic downstream facts or return a safe409. All identity/source/actor
preparation precedes sorted Users, existing account locks and the Org arbiter;
changed closure returns retryable429 rather than discovering late identities.

Paddle evidence uses the eighth typed B04 parent lab_paddle_command. Prepare with
context=null, PUT and finalize(null) verify unbound bytes outside retained locks.
Execute creates the genuine physical fact, LabCommand and exact AttachmentLink in
one atomic transaction; the final deferred boundary requires its completed result.
Only those three paddle actions are operational contexts. Subsequent contextual
finalize/download checks current actor/org/declared evidence and physical scope.
The seven old parent branches and their byte/verification policies remain intact.

No new courier event or sync result code is introduced. History7 adds lab_recount,
lab_adjudication and lab_paddle_reuse to the same publisher; root2/supplies1 and
the18 older kinds remain. Persistence is not a claim of courier delivery or
operational biological certification. Structural validation remains400 fields,
absent actions403, unknown/foreign/hidden subjects404, typed state/configuration/
independence/material conflicts409, real NOWAIT contention429 with Retry-After.

## Home, universal search and record history (#123, B-27)

All three endpoints need `home.read`, seeded only for the web profiles (admin, supervisor,
entomologist, coordinator, warehouse); courier, community promoter, regulatory and `government`
do not get it, so the phone cannot call them. `/search/` also has a per-user `search` throttle
scope (`THROTTLE_SEARCH_RATE`, default `60/min`, answers `429 throttled`). Each record type then rechecks its own read permission and both scope
dimensions through the visibility rule of its domain (incidents: `scoped_incidents`; shipments:
`shipment_rows`; samples: `sample_rows` from `lab.samples.selectors`; bags: `scoped_bags` from `lab.access` with `egg_count.read`; motorcycles, quadrants, sampling points: the paired action/center/quadrant
filter). A type the caller cannot read is absent from search (no group, no count) and its history
is `404`; unknown, foreign, out-of-scope and hidden-type codes give the same `404` or empty
answer. Responses are `Cache-Control: private, no-store`. The organization is the membership's,
never a parameter.

| Endpoint                                                 | Contract                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /home/summary/`                                     | `{cutoff, cards[{key, value, resource, filters, cutoff}], critical[], attention[], link_filters{critical, attention}, support}`. Card values use the same function and filters as the incident list they link to (`kind=reported` plus `state`, `severity`, `overdue`, `escalated`), so card and list cannot differ. `critical` is open critical incidents, `attention` is overdue ones (5 each, `{type, code, severity, deadline}`). A member with `home.read` but no readable type gets empty lists and `support: {contact}` (the organization `support_contact`); everyone else gets `support: null`.                                                                                                                                                                                                                                                      |
| `GET /search/?q=&include_voided=&type=&page=&page_size=` | `q` is a case-insensitive code prefix (1-50 chars, no NUL; else `400 validation_error` on `fields.q`). Groups per readable type: `{type, count, hits[{type, id, code, is_voided}]}`; `count` covers only accessible records; `page`/`page_size` (default 5, max 50) slice every group, `type` limits to one. Voided records are excluded unless `include_voided=true`, then flagged `is_voided`. Types: `incident`, `motorcycle`, `quadrant`, `sampling_point`, `shipment`, `sample`, `bag`, and since #449 `shift`, `lot`, `supply`, `location`, `transfer`, `discrepancy`, `permit`, `release`, `pcr`, `center`.                                                                                                                                                                                                                                            |
| `GET /records/{type}/{code}/history/?cursor=&page_size=` | The path segment is the human code, never a database id. `{record, results[], next_cursor}`, newest first (default 25, max 100). Entry: `{source_type, source_id, occurred_at, kind, author{username} or null, reason or null, refs[{type, code}], params}`; `kind` is a code, never text. The cursor is opaque and keyed by (time, source type, row id), so it stays stable while rows are appended; a malformed one, or one whose time has no UTC offset, is `400` with `fields.cursor` code `invalid_cursor`. Voided provenance (reason, author, time) is always included. Sources: incident events, its field event and that event void; motorcycle block events and void; quadrant and sampling-point versions and point decisions; shipment creation, revisions (`supersedes`) and void. A related shipment is listed only when the caller can read it. |

### Record jump for every record page (#449)

The palette (Ctrl+K) opens any record page by its human code, so search covers
every type that has one. Each added type reuses the read rule of its own API:
`shift` (`shift.read`, the paired filter then `shifts.validation.readable_shifts`),
`lot` / `supply` / `location` (`lot.read` / `supply_type.read` / `location.read`
through `inventory.access.scoped_inventory`), `transfer` and `discrepancy`
(`transfer.read` / `discrepancy.read` through `inventory.transfers.scope.visible_transfers`),
`permit` (`permit.manage`, `scoped_permits`), `release` (`release.read`,
`scoped_releases`), `pcr` (`pcr.read`, every batch of the organization, as the PCR
list) and `center` (`center.read`, the paired filter). Only `pcr` has a void
(`void` batch event). These types have no unified history yet: their history is
empty and their record pages keep showing their own.

### Laboratory sample and bag discovery (#363)

The `sample` type uses `sample.read` and the sample's existing human `code`.
One complete action grant covers both its retained center/quadrant and its actual
Reading, Lot or Release source context before search, counts or history. Split
grants cannot combine those contexts; a center-only Lot keeps its genuine null
quadrant. Unknown, foreign and out-of-scope codes remain indistinguishable.

Sample history includes collection (`sample.collect`), reception (`sample.receive`),
all result attempts (`sample.result`, with `revision`, `status`, nullable `result`
and `repeat_of` params) and the source event's real `record.void` provenance.
Invalid/disputed attempts remain visible without contributing to prevalence.
Attempts have no independent human code or individual void model; a sample event's
void applies to the retained sample, and existing receipt/result dependencies
still block a new void. No laboratory write or analytical rule is changed.

Identity decision: result attempts stay inside their sample history; egg counts
stay inside the `bag` history reached by the existing `Bag.code`. Neither
attempts nor counts have their own human codes, and
discovery does not manufacture any. The additional record types are `sample`
and `bag`.

The `bag` type requires `egg_count.read` and reuses `lab.access.scoped_bags`:
one grant must cover the actual Reading's center/quadrant pair before search,
counts or history. History includes reception (`bag.receive`, requiring the
existing reception selector's paired `bag.receive` authority), counts
(`lab.count`, with `value` and `ordinal`), independent recounts (`lab.recount`, with `count_id`,
`request_id`, `role` and `value`), adjudications (`lab.adjudication`, with `count_id`,
`request_id` and the selected `value`), rejections (`lab.rejection`), each real
result void (`record.void`, with `count_id` or `rejection_id` and `reason_code`)
and the Bag source event's void provenance.
Voiding a count does not void the Bag; voided source Bags are hidden from search
unless `include_voided=true` and remain resolvable for history.

Count, rejection and result-void entries use `lab.selectors.result_rows` with voids included,
preserving the independent-QA blindness predicate before the timeline's limit.
The Bag identity remains readable while blind numeric facts are hidden. Numeric
history resolves the authorized human code before writer arbitration. Only pages
containing numeric facts enter `publish_history_batch` and its own
`numeric_read_transaction` (waiting locks, never NOWAIT), which revalidates the
session, current scope and blindness under the lock and records disclosure for
the returned page only, including inferential count-void entries.
An unseen lookahead row does not create a disclosure or affect recount eligibility.

Web search cards, "View all" filters and related-record links accept both types
and translate their labels and timeline kinds through shared es-MX/en messages.
Sample and Bag links open `/records/{type}/{code}`; the web router has no
dedicated Sample or Bag detail screen.

## Platform administration (`/api/v1/platform/`)

The only cross-organization surface. Every endpoint requires a web session (device bearer tokens
answer `401`) whose user holds an active platform role (`403 permission_denied` otherwise),
including organization admins. Reads are throttled per user (`platform`, 120/min) and writes also
by `platform_write` (60/hour); both are env-configurable. Organizations are addressed by slug and
no endpoint returns organization business data. `X-Organization` is never used to authorize.

- `GET /platform/organizations/?search=&status=active|suspended&ordering=` (page paging):
  `slug, name, country, timezone, is_active, users_count, centers_count, has_logo, created_at`.
- `POST /platform/organizations/`: `name, slug, country, timezone, epi_week, languages[],
centers[{code,name}] (1..20), admin_first_name, admin_last_name, admin_username, admin_email,
admin_delivery=password|invite`. One transaction: organization, default profiles, permissions,
  catalogs and rules, centers, a NEW admin account with the `admin` profile and all scope.
  `201 {organization, admin{username, delivery, temporary_password}}`. `temporary_password` is
  random (about 95 bits), returned once (`Cache-Control: no-store`) and never stored or logged; with
  `invite` it is null and the existing password-reset email is sent after commit. Field codes:
  `slug_taken`, `invalid_slug` (also the reserved `new-organization`), `username_taken`,
  `duplicate_center_code`, `center_code_taken`.
- `GET /platform/organizations/{slug}/`: settings, `centers[]`, `admins[]` (username, names,
  email), last 50 `history[]` (`action, created_at, actor_name, reason`).
- `POST .../centers/`, `POST .../admins/` (a new account only; an existing username is never
  reused), `POST .../apply-defaults/` (idempotent seeds), `GET|POST .../logo/` (same PNG validator
  as `/organization/logo/`), `POST .../suspend/` and `.../reactivate/` with a required `reason`
  (void-reason length limits). Suspension keeps every record; members get `no_active_membership`.
- `GET /platform/availability/?slug=&username=`: `{slug_available, username_available}`.

`/me/` adds `is_platform_admin`. A platform admin with no membership gets `200` with
`organization: null`, `organizations: []` and no permissions (instead of `403`); a named
`X-Organization` is still refused.

### Temporary passwords, revocation and suspension (security review of the platform)

- A `password` delivery sets `User.must_change_password` and `temporary_password_expires_at`
  (`PLATFORM_TEMPORARY_PASSWORD_HOURS`, default 72). Sign-in works until expiry (afterwards it is
  `401 invalid_credentials`); `/me/` reports `must_change_password: true` and every other API call
  answers `403 password_change_required` except `/me/`, `/auth/logout/` and
  `POST /auth/password-change/ {current_password, new_password}` (session only, throttled
  `password_change`, 10/hour; `204`; keeps the web session, revokes device sessions). A password
  reset also clears the flag.
- `PlatformAuditEntry` also refuses `TRUNCATE` (statement trigger).
- `manage.py revoke_platform_admin --username <u>` deactivates the role and appends
  `platform_admin.revoke`.
- Suspending an organization also revokes its device sessions (`membership_inactive`) and ends
  its members' web sessions right away; the acting platform admin keeps their session.

## Auth policy and privacy notice (#125, decisions 204-205)

Every response, errors included, carries an opaque server-generated `X-Correlation-ID`; clients
show it as the support reference and never send their own. Refresh tokens expire at the earlier of
the idle window and the 90-day absolute maximum from the initial login. The web session is a fixed
12 h with no keep-alive endpoint. `GET /privacy-notice/` returns the current notice and whether
the caller acknowledged it; `POST /privacy-notice/acknowledgments/` `{version, channel,
optional_purpose_consents}` records the receipt once (optional consents stored separately).
`GET /me/` adds `auth_policy`, `support` and `notice`.

## Larval EA-1 surveys and indices (#119, B-23)

Optional per-organization module (decisions 206-207). Session cookie + CSRF; the organization comes from the membership.

| Route | Permission | Behavior |
|-------|------------|----------|
| `GET /larval-module/` | `larval_survey.read` | `{enabled, adopted_metrics, since}`; no setting yet is `enabled:false`, `adopted_metrics:["ipp","icpp"]`. |
| `POST /larval-module/` | `larval_module.enable` | `{enabled, adopted_metrics?}` appends a setting (`201`). Unknown metric is `400 unknown_metric`. |
| `GET /larval-protocols/` | `larval_survey.read` | Named versions: `{code, species[], metrics[{code, numerator, denominator, unit, aliases, adopted, banded}]}`. |
| `GET /larval-surveys/` | `larval_survey.read` | Page-number paging; filters `center`, `quadrant`, `species`, `protocol`, `date_from`, `date_to`, `include_voided`, `ordering` (`-surveyed_on` default, `surveyed_on`, `code`, `-code`), scoped `?code=`. |
| `GET /larval-surveys/{id}/` | `larval_survey.read` | Raw counts, `calculations[]`, status. |
| `POST /larval-surveys/` | `larval_survey.create` | `{quadrant, surveyed_on, species, protocol?, houses_inspected, houses_positive, containers_inspected, containers_positive, total_pupae, houses_positive_pupae}`; `201`. |
| `POST /larval-surveys/{id}/void/` | `larval_survey.void` | `{reason}`; `204`, `409 already_voided`. |
| `GET /dashboards/larval/?date_from=&date_to=&granularity=day\|week&center=&quadrant=` (#457) | `larval_survey.read` | Same filters as the other dashboards (foreign or out-of-grant center/quadrant `404`). `{cutoff, filters, module:{enabled, adopted_metrics}, surveys, voided, figures:{ipp,icpp,icp,irp,breteau}, series:[{period, epi_week?, surveys, figures}]}`. Each figure is `{value, unit, numerator, denominator, n, reason, protocol, partial, cutoff, link_filters}` over the SUMS of live (non-voided) surveys, one half-up rounding; `reason` is `zero_denominator` or `protocol_not_verified` (value null: show "[PENDIENTE]"). Empty periods are zero denominators, never zero values. Disabled module still reads. |
| `GET /export-jobs/{id}/revisions/` (#457) | `export.run`, requester only | Original and revised exports, oldest first: `[{revision (1 = original), reason (null for 1), job: ExportJob, sha256, size_bytes}]`. `{id}` may be any job of the chain. Foreign, other-user or unknown `404`. |
| `POST /export-jobs/{id}/revisions/` (#457) | `export.run`, requester only | `{reason}` (10..1000 chars, else `400`) re-runs the original request as a new job linked by an insert-only `ReportRevision`; `202 {job_id, status_url}`. Original not `ready`/`expired`: `409 export_not_revisable`. |
| `GET /export-jobs/{id}/preview/` (#457) | `export.run`, requester only | First 50 rows of the stored artifact: `{job_id, columns, rows, row_count, truncated}`. Same authority/expiry/RFC-grant/hash checks as download (`409 export_not_ready`, `export_expired`, `export_failed`). Generic table; no legal edition. |
| `GET /export-jobs/{id}/preview-pdf/` (#457) | `export.run`, requester only | The same rows as a generic table PDF (`application/pdf`, `private, no-store`). |

Each `calculations[]` item is `{metric, numerator, denominator, value|null, unit, protocol, reason|null, band}`;
`reason` is `zero_denominator` or `protocol_not_verified`; `band` is `{status: classified|unconfigured|not_applicable, code, protocol}`.
Writes while the module is disabled return `409 module_disabled` (safe `blocked_by`); reads keep working. Field errors
(`400 validation_error`): `exceeds_inspected`, `below_houses_positive_pupae`, `species_protocol_mismatch`,
`unknown_protocol`, `future_date`, `source_mixing_not_allowed`, `min_value`. A foreign or out-of-scope quadrant or survey is `404`.

## Holiday calendars and business days (#462 S5, ADR 229)

Insert-only `HolidayCalendarVersion` revisions per year; see [the holidays app](../backend/holidays/README.md) for the full contract. `GET/POST /holiday-calendars/` (`organization.read` / `organization.update`) read the in-force country set and local overlay of the caller's organization and append an overlay revision; `GET/POST /platform/holiday-calendars/` (platform admins) do the same for country sets. Writes carry `expected_revision` (409 `holiday_calendar_conflict` when stale). `GET /business-days/?from=&add=` answers `{from, add, date}`; a year without a country set is 409 `holiday_calendar_missing` with `blocked_by[0].params.year`. Server deadlines call `holidays.business_days.add` and never trust a client date.
