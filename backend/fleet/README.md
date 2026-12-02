# fleet

## Review integration (#113)

NEW in_review FuelLoad writes roll back. Baselines/maxima/metrics require shared
effective source selection (accepted ingest or receipt). Legacy adoption never
changes provisional/threshold/baseline/history or reruns the writer. Fuel v1 facts
copy the SAME selected original baseline/neighbors/maximum/thresholds/assessment
before rollback. Changed original applicability blocks fuel_context_changed;
unknown causal baseline is not invented.
For a pending motorcycle change on an effective opening, the replacement's genuine
fuel comparison is retained before any effects and revalidated on explicit review.
Fuel naming A after an undecided A -> B change has fuel comparison `available: False`;
the old motorcycle's baseline cannot stand in for B. A pending opening also has no
available comparison. After a terminal parent decision, each held fuel child is
explicitly evaluated against the actual server use at its own `device_time`,
independently of siblings and mutable hold-time context (decision 185).
Accepting the shift close first does not strand a held load captured within the
actual ended use. Later fuel readings or use endings cannot turn an earlier held
capture into an odometer decrease; genuine capture-time decreases still block.
Severe review safety proof is current
administrative attestation, not maintenance: real Motorcycle -> fresh ServiceRecord
inspection locks, review_item.decide + motorcycle.service_clear, exact review proof.
Only its own derived hold ends. void_history under those same locks and the raw
BEFORE UPDATE guard refuse dependent inspection void (service_has_safety_disposition).
No fake BlockEvent/InspectionClearance; other #103 faults remain.

Issue #103 (B-05), backend only. Reuses shifts.Motorcycle, Shift and the existing
motorcycles viewset. No field-catalog snapshot fields change. Read ../README.md,
../shifts/README.md and ../../docs/sync.md before changing these flows.

## Boundaries and locks

models.py holds ServiceRecord, ResponsibilityLetter, FuelLoad and InspectionClearance.
services.py owns maintenance, letters and named clearance; fuel_services.py owns the
fuel event; selectors.py owns operational metrics and audit replay. Payloads,
serializers and views only validate and delegate. AppConfig.ready registers fuel.load
and the shifts.extensions hooks: shifts imports no fleet module at module level.

Every fleet write locks Motorcycle, the same arbiter as shift.open. Web writes
try-lock through shifts.access with nowait; PostgreSQL 55P03/40P01 map to existing sync_in_progress 429
and Retry-After. Under sync the account order remains User -> Device ->
DeviceSession -> TokenPair -> courier advisory lock -> Motorcycle. Fuel takes no
additional account locks. There is no network, storage or mail under these locks.
The existing partial unique indexes remain the final allocation arbiters; shift
open/close semantics and severe opening review are unchanged.

Clearance revalidates motorcycle.service_clear after locking, checks revision,
requires normalized reason and nonempty UUID evidence, then atomically inserts
InspectionClearance + MotorcycleBlockEvent and advances Motorcycle.revision.
Audit replay resolves that named fault only. Other severe, service_overdue and
out_of_service blockers survive. A scalar-only nonsevere blocker also survives.
Legacy unblock refuses an unresolved audited severe fault with
409 motorcycle_inspection_required; it cannot bypass the inspection workflow.
Revisions also advance for PATCH, severe blocks and legacy unblock.

## API and scope

All paths are under /api/v1/; organization comes from membership, never a body
selector. Motorcycle has a nullable organizations.Center FK (the actual geography
center identity in this repository). No center means only an explicit all center
grant can read/write it through the admin API. Center none/empty selected denies;
action and center must come from the same effective profile grant. Motorcycles have no quadrant relation,
so quadrant is not an applicable object dimension; a quadrant grant cannot widen
center scope. Foreign/out-of-scope parents and write references return 404.

- Existing GET/POST /motorcycles/, GET/PATCH /motorcycles/{id}/ add center,
  revision, and ?center=; detail includes read-only metrics. Code stays immutable; scoped ?code=
  and page-number paging remain. PATCH cannot move a motorcycle outside actor scope.
- GET/POST /motorcycles/{id}/services/ and /responsibility-letters/; history lists
  use page-number paging and server ordering. POST .../{record_id}/void/ uses
  the shared reason_code/reason resolver; content is immutable and dependents stay.
- POST /motorcycles/{id}/clear-fault/ takes fault_id, evidence_ids, reason and
  expected_revision; conflicts have safe blocked_by, fields are 400-only.
- GET /fuel-loads/: motorcycle, courier, efficiency_status, date_from (inclusive),
  date_before (exclusive), ordering and page-number paging. Provisional evidence is
  visible explicitly but excluded from operational metrics and interval baselines.
- GET /incidents/: severe-check block audits and their inspection-clearance state,
  scoped through motorcycle center; page-number paging and created_at ordering.

### Scoped fault history and clearance reads (#296)

The single incident facade defaults to fleet mode. Its optional exact
`motorcycle=<UUID>` facet applies only to that mode. The current motorcycle.read
action is required before validation/discovery, and the parent is resolved through
the same tenant/effective-center Motorcycle queryset as the existing fault list.
Unknown, foreign and inaccessible parents share 404; malformed or blank values
return the normal 400 envelope under fields.motorcycle. Repeated parameters use
the last value. Filtering precedes count, ordering and paging; an authorized parent
without faults returns an empty page. Omitting the facet preserves the old list.
Reported mode ignores the unsupported parameter, including malformed values; no
reported filter, grant or write behavior changes.

Fleet rows retain is_cleared/cleared_at and add nullable `clearance` with exactly
`id`, `created_at`, `reviewer`, `reason` and `evidence_ids` from the real immutable
InspectionClearance. Reviewer is its User UUID, without a name/email/profile lookup.
Evidence values are original public upload UUIDs, not URLs or bytes. Current
motorcycle.read alone permits this audit projection; it grants no clearance,
manage or upload action. The existing exact-fault download policy still checks
current organization/read authority before and after private I/O.

The two nested services/responsibility-letters GET lists now advertise their
existing optional `include_voided` parameter. Runtime semantics are unchanged:
case-insensitive literal true includes voided rows; other values retain default
hiding. POST/void actions gain no parameter or validation. No model, writer,
permission/default, blocker or allocation behavior changes. The existing B05/B06
journeys and OpenAPI owner cover these additions; B04 remains the private-download
authority owner rather than a duplicated test matrix.

Admin reads require motorcycle.read. Service/letter writes require
motorcycle.manage; clear-fault requires motorcycle.service_clear. Admin/supervisor
receive service_clear through existing once-only seed bookkeeping; revoked grants
are never restored. Web uses existing session+CSRF; field sync remains pinned
bearer only.

Field capture checks the motorcycle's current center through the same paired
`field_event.sync` grant as `shift.open`, `shift.close` and
`shift.motorcycle_change`. `fuel.load` rechecks before and after acquiring the
motorcycle lock, in addition to the courier's own matching shift/use at capture
time. A removed center grant rejects capture as `motorcycle_unknown`, without
writing fuel or disclosing existence. An unassigned motorcycle needs an explicit
all-centers grant; unrelated action grants cannot widen it. Review acceptance
uses the retained historical scope, rather than the courier's current grant.
No `motorcycle.manage` permission is required for field capture.

## History and due metrics

ORM immutable managers and PostgreSQL triggers reject updates/deletes. Service and
letter void metadata can transition once through the shared resolver; payloads
remain intact. Fuel event is unique and entirely immutable. Fuel void is refused
(fuel_event_not_voidable), preserving every dependent interval and original ingest
verdict; #113 acceptance preserves this real dependent-interval rule.

Each service explicitly configures optional service_interval_km/days; absent values
stay null, with no inferred sample-screen schedule. Its immutable provenance keeps
source service id and both intervals. Detail metrics expose last_service,
next_service_due_km/date, latest_odometer, latest_efficiency, efficiency_status and
due_metric_provenance. Voided services and fuel without an effective source never
enter metrics; adopted legacy rows keep their original provisional flag.
Dates add configured days to performed_at, not server receipt time.

## Fuel

fuel.load schema 1 has motorcycle_id (the immutable human code, deliberately the
same identity as shift.open's motorcycle_code), litres, amount, currency (uppercase
three-letter), odometer_km (0..999999), nullable receipt_upload_id and is_full_refill.
The courier must have an open shift on exactly that motorcycle. Litres/amount are
positive finite Decimals. Receipt absence persists as receipt_pending=true.

Only a full refill immediately following an accepted full refill of the same
motorcycle, without intervening partial loads, is comparable. Unknown/partial,
late and equal-device-time intervals are unavailable. Efficiency is distance over
current litres. Thresholds and provenance come from the same annotated rows of one
list_parameters_with_current query at device_time; Decimal values, version ids and
effective_from are persisted, with baseline id. No separate rules_at read is used.
Compare unrounded efficiency: 15 and 60 are inclusive with the seeded rules; 14.99/60.01 request review. A lower
odometer retains evidence in review. No advisory refuses capture or shift close.
A replay returns the immutable original event result and creates no second FuelLoad.

The fuel handler captures its original calculation facts before raising review.
The pipeline rolls back the operational savepoint while retaining preparation
locks, then persists those copied facts with the immutable source/item.

[ASSUMPTION] No upload/evidence model exists: receipt/document/evidence references
are opaque UUIDs validated for format, not verified storage ownership. No storage
call is made. Receipt null is explicit; evidence lists are bounded to 50 ids.
#113 supported acceptance applies once or adopts complete legacy rows via a
receipt. NEW externally flagged/advisory sources create no FuelLoad until accepted.
No original FieldEvent status, clock, snapshot token or provenance is rewritten.
[ASSUMPTION] Fuel decimals allow three litre and two currency decimal places;
service interval representation is per-service configuration, not a global default.

## Verification

Acceptance -> test map is at the top of tests/test_fleet_b_05.py. PostgreSQL is
required for its migrations, trigger guards and barrier allocation/clearance test;
Docker is prohibited for this implementer, so the lead must run these checks.
Fuel capture tests use plain courier phones with field_event.sync only. Input and
registry contracts run without a DB in test_fleet_payloads.py and existing
test_sync_registry.py. test_fleet_fuel_rules.py deterministically supplies discordant
old values/new version rows and checks that limits and provenance use the same
source, including an unconfigured limit. It fails against the former two-read
implementation. This is a unit regression, not a PostgreSQL publication barrier;
no live database concurrency was exercised. No dependencies are added.

Official APIs checked for this implementation:
- https://docs.djangoproject.com/en/5.2/ref/models/querysets/#select-for-update
- https://www.django-rest-framework.org/api-guide/fields/#decimalfield


### Local delivery checks (2026-11-05)

The existing backend/.venv has Django 5.2.19 / DRF 3.18.3 / Shapely 2.2.0;
no packages were installed. Dotenv loading was disabled for every check.

- `ruff check backend`: passed. `ruff format --check` on all changed Python
  modules: 48 files already formatted. The full-backend format check reports the
  unchanged tests/test_motorcycle_services.py; it was not reformatted in this issue.
- From backend, `.venv/Scripts/python.exe -m mypy .`: passed, 164 source files,
  including strict fleet.fuel_services and shifts.access.
- From backend, `.venv/Scripts/python.exe -m pytest tests/test_structure.py
  tests/test_fleet_payloads.py tests/test_sync_registry.py
  tests/test_motorcycle_serializers.py -m "not django_db" -q`: 33 passed,
  18 PostgreSQL cases deselected.
- `.venv/Scripts/python.exe -m pytest tests/test_fleet_b_05.py --collect-only -q`:
  11 cases collected; execution is pending PostgreSQL, including both barrier cases.
- `manage.py check`: no issues. Offline MigrationLoader(None) +
  MigrationAutodetector compared all migration states with registered models:
  no drift. This does not validate PostgreSQL SQL/triggers or applied migration history.
- `npm run api:generate`: blocked when uv tried to persist its interpreter cache
  (access denied). The existing virtualenv can run the export directly, without
  installing packages, modifying permissions or relocating that cache:
  `backend/.venv/Scripts/python.exe backend/manage.py spectacular --validate
  --fail-on-warn --file packages/api-client/openapi.yaml`, using dev settings and
  throwaway bootstrap URLs. Passed with no warnings; no DB/Redis connection needed.
  `npm exec --workspace=packages/api-client --no-install -- openapi-typescript
  openapi.yaml --output src/generated/schema.ts` regenerated the client; generated
  files were normalized to LF, never hand-edited. Client `tsc --noEmit` passed.
- `npm test --workspace=packages/i18n`: 13 passed; its typecheck passed.
  `npm test --workspace=packages/api-client`: 19 passed.
- `git diff --check`: passed. No commit/push, web/mobile edits or lockfile changes.

Not verified: PostgreSQL-backed service/API/concurrency tests, actual migration and
trigger execution, CI or remote issue state (gh issue view 103 returned HTTP 401).
An initial makemigrations history check inherited test settings' port 5432 and was
refused; subsequent commands used an explicit throwaway configuration and offline
migration inspection. No PostgreSQL data was accessed; Docker was not invoked.

## Verified clearance evidence (#102)

clear_fault requires verification plus an immutable binding to the exact fault
before writes. Current service_clear and Motorcycle serialization are unchanged.
Sorted Upload NOWAIT locks follow Motorcycle; no new account/Organization/FieldEvent
lock or storage I/O occurs below it. Pending/foreign/unbound/other-fault evidence
returns 409 motorcycle_evidence_not_ready and rolls back. Later finalize permits a
fresh authorized clearance. See ../uploads/README.md and its integration test map.

## Single incident facade (#104)

The incidents app owns the single /incidents/ router registration and retains the
fleet-incident basename. Unqualified GET and kind=fleet reuse this app's existing
list queryset, Incident serializer, permission, filters and ordering. Rich reported
incidents require kind=reported; they do not replace MotorcycleBlockEvent history
or clear inspection faults. Severe block creation publishes its existing immutable
audit cause after commit; B-07 owns delivery. No fleet safety rule changes.

## Operations dashboard source mode (#122)

The existing `/fuel-loads/` list supports `dashboard=operations` and the figure's
inclusive local-date `date_from`/`date_to`, optional `center`, and
`cohort=fuel|voided|unapplied|provisional`. This explicit mode uses the SHIFT
opening time, preserving the existing operations formula, rather than the default
list's aware fuel-capture timestamp bounds. The ordinary FuelLoad page/DTO is
retained. Analytics, motorcycle.read and shift.read independently cover the whole
retained motorcycle-center vector of every included shift; no split grant union.
Fuel quantities exclude sources in mutually exclusive order: voided, unapplied,
then effective provisional. This follows the current fleet rule; the old analytics
route's provisional inclusion is not carried into the new read model.
Center-only fleet figures do not support quadrant filtering. The denominator
links to `/shifts/?dashboard=operations&cohort=kilometres` and its minimal
`dashboard_sources` facts, under the same complete center-vector authority.
