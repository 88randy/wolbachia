# shifts

## Motorcycle uses (#389 part 1)

`ShiftMotorcycleUse` records each motorcycle segment with organization/author,
sequence, start source/time/km, reason/note and nullable end source/time/km.
`odometer_open_km` permanently describes the FIRST motorcycle; use 1 retains its identity.
Since part 2, `Shift.motorcycle` points to the current (or final) motorcycle. Opening inserts use 1 in the same savepoint;
closing checks the current open use's `start_km` and ends it in that savepoint.
The synthetic history bulk writer also inserts a matching closed use for every
historical shift, preserving its original start/end source facts.
A failed/reviewed operation rolls back both lifecycle rows. The model permits only
the end fields to be saved; PostgreSQL permits exactly one complete open-to-ended
transition, refuses other updates/deletes and requires complete end fields even
on direct inserts. Unique `(shift, sequence)` and partial open-use uniques on
motorcycle and shift are the database arbiters. Opening checks retain `use=NULL`;
checks attributed to a later use are unique by `(use, item)`. The existing check
immutability trigger is unchanged.

Open-shift dashboard and center-closure counts follow the open use's motorcycle
center. Fuel charts sum each ended use's own `end_km - start_km`, filtered by that
use's motorcycle scope; odometers from different motorcycles are never subtracted.
Fuel and safety checks resolve the motorcycle at the capture's device time;
odometer maxima include every use's start/end. Whole-shift validation and attribution
retain the history; individual event authorization covers its actual subjects. Recovery's existing
`open_shift` shape reads the current use. No API shape, permission, catalog,
`shift.motorcycle_change` handler, mobile or web behavior is added in this part.
Single-use shifts retain their existing attribution despite inaccurate device
times. Multiple uses resolve half-open intervals, including the final close
instant; safety still precedes the after-close review on the last motorcycle.
Close review subjects retain the final use from its start onward, even when a
recovery has already ended it before the pending close's device time. Earlier
captures still resolve to their historical use, including an A to B to A history.

Migration `0006_shift_motorcycle_use` is an atomic cutover requiring the WHOLE
backend to stop, including API, worker and beat. Let outstanding transactions
finish, then use the matching backend image for the migration and restart:

```bash
docker compose stop api worker beat
docker compose run --rm api python manage.py migrate
docker compose up -d
```

Phones queue events offline during this maintenance window. Do not restart old
backend code after the migration: closing a shift would fail because old code
does not end its use, reopening the lost-shift recovery loop from #383.
The migration takes `ACCESS EXCLUSIVE` locks on shifts tables and
`SHARE ROW EXCLUSIVE` locks on `field_sync_fieldevent`, organizations and users;
pausing only sync writes is insufficient. A two-second local lock timeout bounds
lock acquisition; it does not bound the duration of a successful backfill/index
build. Historical models insert bounded batches, preserve the original
author/creation time and opening/closing facts, and leave checks NULL.
The motorcycle open constraint moves off Shift, so a future switch can free the
first motorcycle. Existing-table check indexes are rebuilt under this coordinated
backend stop; this is not a rolling deployment with concurrent old code.
For rollback, stop the whole backend again and run
`docker compose run --rm api python manage.py migrate shifts 0005` before
restarting the old backend image. Downgrade reacquires the write locks and refuses
any nonrepresentable use/check facts BEFORE removing constraints or data. With one matching use per Shift and
only opening checks, it restores the old uniques and removes only the derived
schema; original shifts/events/checks remain byte-for-byte equivalent. Multiple
uses or attributed checks refuse rollback; retain the matching backend in that case.

Tests: `test_motorcycle_use_model_389.py`, `test_motorcycle_use_attribution_389.py`,
`test_motorcycle_use_readers_389.py`, `test_motorcycle_use_rechecks_389.py`,
`test_motorcycle_use_close_concurrency_389.py` and
`test_motorcycle_use_recovery_389.py`. Migration coverage stays in the
registered `test_review_migrations_113.py` owner:
`test_migration_backfills_open_and_closed_shifts_and_roundtrip_retains_original_provenance`
and `test_migration_reverse_refuses_discarding_new_use_facts`.
Migration APIs follow [Django 5.2 migration operations](https://docs.djangoproject.com/en/5.2/ref/migration-operations/);
guards follow [PostgreSQL 18 triggers](https://www.postgresql.org/docs/18/sql-createtrigger.html).

## Motorcycle change event (#389 part 2)

`shift.motorcycle_change` schema 1 ends the active use, inserts its successor and
the replacement's checklist, then updates `Shift.motorcycle` in one event savepoint.
Opening facts remain immutable. The replacement guard in `0007_current_motorcycle_guard`
allows the pointer update only while open and only when consecutive uses share
the ending/starting event and instant. It replaces a function without rebuilding
tables or indexes. Rollback refuses any use with sequence greater than 1, including
A -> B -> A; retain the
matching backend after actual changes. Catalog and review guard migrations also
preserve retained choices and safety facts on rollback.
Use the same whole-backend stop/migrate/restart procedure above with the matching
image before enabling phones to send this event; old backend instances do not
recognize it. No production rollout or production-volume timing is implied.

The courier try-lock precedes the union of all historical, source and target
motorcycles in PK order, followed by Shift. Fresh ordered use IDs are compared
after locking, including A -> B -> A. Contention returns 429; snapshot readers
remain ordinary reads. Close and whole-shift validation retain every used motorcycle.
Change checks scope only for source/target; close checks only the current use.
A historical motorcycle moved outside the courier's scope remains locked and
attributed without preventing either operation.

Use the active `motorcycle-change-reason` catalog. `other` requires `note`.
Source/target codes must differ; the source must match the current use. Neither
change nor close, including explicit review acceptance, may end a use before its
device start or below its starting odometer. A capture before that use's start is
`invalid_payload`; clock-skew acknowledgement cannot waive either invariant.
Both odometers retain the existing range and other decreased-reading rules. Severe
replacement checks, lower odometers and clock skew retain a source `in_review`
without operational changes. Its severe hold pins the replacement. Review scope
includes both allocations; acceptance applies once, and source-bound safety void
requires a real replacement inspection and verified evidence.

Only an undecided `shift.motorcycle_change` holds causal children. Every later
shift-checked event, and close/change themselves, retains the latest earlier
undecided change as its exact parent, `in_review` with `causal_parent_pending` and
without writes. Accept, void or reject releases that dependency for each child's
explicit review against the actual server use at the child's `device_time`; no
terminal parent decision automatically replays or authorizes a child. After a
parent applies, sibling children resolve independently against their actual
use/motorcycle. Mutable context observed while held is not authority.
Chained changes retain each undecided predecessor even when the opening
is itself pending. See decision 185.

For breakdowns, submit the existing configured `incident.report` in the same batch
with an explicit old-motorcycle resource reference. Incident type configuration
alone determines dispatch blocking. Batch commit is atomic; existing per-event
results/savepoints remain independent, so callers inspect both results. No new
pair identifier, automatic incident type or photo reference contract is introduced.
The existing own `open_shift` snapshot follows the current use in both bootstrap
and changes; its shape and producer versions remain unchanged.

## Motorcycle use history pagination (#389, #437)

`GET /motorcycles/{id}/uses/` retains the shift list's complete `shift.read`
authorization, including all historical motorcycles, work and supply assignments.
The shared `readable_shift_candidates` selector filters motorcycle centers in SQL;
the uses reference that queryset through `shift__in`, ordered by descending device
start time and UUID, with SQL count/limit/offset before materialization.

The remaining rule cannot be translated narrowly to SQL: source subjects validate
original envelope hashes/snapshots through registered payload serializers and may
recursively resolve voided sources. Supply assignments also require one grant for
the combined shift vector. The canonical `readable_shifts` check therefore runs
only on the distinct shifts of the requested page, never the whole history.
Its cost depends on that page's work and assignments, not earlier/later shifts.
For scoped readers, `count`, `next` and `previous` describe SQL candidates; the
final check can leave a short or empty page. Follow `next` even after an empty
page. No unreadable use row is serialized, and pages are not backfilled by scanning
additional history. Organization-wide readers retain exact totals and full pages.

The subquery and slicing use the [Django QuerySet API](https://docs.djangoproject.com/en/5.2/ref/models/querysets/).
Regression tests: `test_a_scoped_history_page_does_not_load_every_shift` and
`test_history_hides_a_use_when_the_shifts_work_is_outside_scope` in
`tests/test_motorcycle_use_api_389.py`.

## Lost-shift recovery (#383)

Bootstrap and every normal sync changes page carry optional nullable root
`open_shift: {shift_id, code, motorcycle_code, opened_at_device, current_start_km}`.
The reader registered from `ShiftsConfig.ready()` returns only the requesting
courier's OPEN Shift in the authenticated organization under the existing courier
lock. `field_sync` imports no shift domain code. Revoked/final no-pull pages
return null. The snapshot participates in bootstrap content/ETag hashing; opening
and closing change it. This follows `sample_capture`: root contract version 2
and BundleProducer versions stay unchanged for additive optional metadata.

Recovery queues an ordinary `shift.close` with the server Shift UUID, required
odometer and optional note before the new opening. `close_shift` authorizes the
courier and organization, regardless of opening device. `Shift.device` keeps the
opening device and `closed_event.device` records the closing device, including
same-courier device replacement. No force-close endpoint, permission or new event
is added. The phone stores the snapshot in KV, gates foreign-to-local openings
unless a local close is pending, and re-bootstraps on `shift_already_open`.

Review preparation and execution dispatch exact `shift.open`/`shift.close` types;
unknown types raise instead of falling through to close. Regression coverage:
`tests/test_shift_review_dispatch_383.py` and the open-shift recovery tests.

If a fresh recovery close ends a shift while an earlier close remains in review,
the earlier item's inspection reports `can_accept=false` with `shift_not_open`.
Acceptance returns `409 review_blocked`; the supervisor can resolve that item with
the existing explicit void action (`201`, terminal `voided`). The immutable
original event remains `in_review`, without an effect receipt, and the recovery
close keeps its closing event, odometer and provenance.

## Review integration (#113)

NEW in_review open/close creates no Shift/check/block or lifecycle change. Severe
pending safety derives a hold and real critical-review audit. A complete unadopted
legacy OPEN frame grants no new work authority; a NEW same-owner/current-scoped
valid close may exit that exact frame without accepting its opening or clearing
holds. Mandatory close/maxima checks remain; another authorized device is allowed.
Reviewed/partial/unproved closure stays pending; no force-close API exists.
Detail adds validation/validation_timeline. POST {id}/approve/ and observe/ require
shift.validate and revision/reason, append only for CLOSED shifts and authorize ALL
source center/quadrant contexts plus current Motorcycle allocation. Approval needs
effective sources/no unresolved safety/reviews; later sources invalidate it.

Whole-frame validation locks only the Shift row through select_for_update(of=self):
all motorcycles of the shift and original source rows are already retained. Related nullable close
joins are inspection data, not additional FOR UPDATE targets. Concurrent new opens
use the retained Organization NOWAIT arbiter; a contending batch retries once after
commit, then a reused shift UUID rejects only that event and preserves its siblings.

The courier's shift ("jornada", issue #68): the day that frames all field work. Read [`docs/sync.md`](../../docs/sync.md) ("Shifts") for the event contract and codes, and [`../field_sync/README.md`](../field_sync/README.md) for the handler registry.

| Module | What lives there |
| --- | --- |
| `models.py` | `Motorcycle` (voidable fleet configuration), `MotorcycleBlockEvent` (insert-only audit), `Shift`, `ShiftMotorcycleUse` (insert once, end once) and insert-only `MotorcycleCheck` |
| `payloads.py` | Payload serializers of `shift.open` and `shift.close` |
| `services.py` | Fleet create/update/void/unblock services; `open_shift` and `close_shift`: the apply functions (rules, writes, `EventRejected` / `EventNeedsReview`) |
| `handlers.py` | Registers both handlers from `AppConfig.ready()` (`checks_shift=False`: they are the shift) |
| `guard.py` | `check_event_shift`: what the pipeline does with the `shift_id` of any other event |
| `selectors.py` | `list_shifts` (filters), `highest_recorded_km` |
| `serializers.py`, `views.py`, `urls.py` | `GET /shifts/` and `GET /shifts/{id}/` (`shift.read`, read-only) |
| `codes.py`, `permissions.py` | Event types, result codes, permission code |

Rules for code here:

- Shift lifecycle is written only by concrete sync/review handlers. POST approve/
  observe/ appends a separate audit decision; no PUT/DELETE or generic lifecycle API.
- `guard.py` is registered with `field_sync.registry.register_envelope_check` from `ShiftsConfig.ready()`; `field_sync` does not import `shifts`.
- A handler validates its own rules and raises `EventRejected` / `EventNeedsReview`; the partial unique indexes `shift_one_open_per_courier`, `use_one_open_per_motorcycle` and `use_one_open_per_shift` are only the backstop (and a reused shift id that loses a primary key race is caught in its own savepoint) (an `IntegrityError` would be a `500` for the whole batch).
- Lock order: account locks (`User` → `Device` → `DeviceSession` → `TokenPair`) → courier advisory try-lock → every involved `Motorcycle`, in primary-key order → `Shift`. Existing retained source/organization arbiters remain in their documented positions before domain locks. Lifecycle close, `decide_shift` and review `prepare_boundary` retain all motorcycles before the Shift and recheck the ordered use identities after the locks; any added use retries, including a return to a previously used motorcycle (A to B to A). Lock timeout/deadlock maps to retryable `429`, and courier contention never waits.
- `shift.open` (#201) checks the current paired `field_event.sync` center grant before attempting a Motorcycle row lock, then rechecks the locked row and current grants before blocked/in-use checks. A denied row never waits for its lock and cannot reveal existence through `429 sync_in_progress`. Each check uses the shared single-statement `membership_snapshots` capture of membership and active profiles; no configuration lock is acquired. Unknown, foreign, voided and out-of-scope codes all return `motorcycle_unknown` with empty params. Unassigned motorcycles require explicit all-center sync scope; unrelated fleet permissions and quadrant scope never widen it. Pending events and final uploads use the server-side snapshot, never the phone's downloaded scope.
- A new result code needs a row in `docs/sync.md` and `sync.result.*` keys in both languages of `packages/i18n` (a test checks it).
- Fleet management (#72) lives in `motorcycle_views.py` and `motorcycle_serializers.py`: `GET/POST /motorcycles/`, `GET/PATCH /motorcycles/{id}/`, `POST .../void/`, `POST .../unblock/`. No delete. Contract and defaults: [API conventions](../../docs/api-conventions.md).
- Fleet writes lock Motorcycle, the same row as `shift.open`, before examining state; void refuses an open shift. Unblock writes the state and an insert-only `MotorcycleBlockEvent` atomically. Unblocking an unblocked motorcycle is `409 motorcycle_not_blocked` without another event. Severe-check blocks record their source field event. The database also refuses audit UPDATE/DELETE.
- Unique codes remain reserved after void. PostgreSQL arbitrates concurrent creates; only that constraint is mapped to `duplicate_code`. Creation accepts code/plate; PATCH accepts plate only; void/block metadata cannot be written through CRUD.
- `GET /field/catalog/` includes a compact `motorcycles` list (`list_snapshot_motorcycles`): blocked motorcycles/reasons remain visible, voided ones do not. Fleet content participates in the existing ETag and sync `catalog_version`. The snapshot keeps its `catalog.read` permission for organization configuration; `/motorcycles/` uses `motorcycle.read`.
- Admin gets manage/unblock/read/service_clear, supervisor gets read/unblock/service_clear, courier gets read. The service_clear grant authorizes inspection clearance of a named fault (#103). Existing permission seed bookkeeping preserves revocations and custom profiles.
- Motorcycle codes are immutable after creation: schema-1 offline events identify motorcycles only by code. PATCH rejects any supplied `code` (even unchanged) with `400 validation_error`, `fields.code: [{code: immutable_code, params: {}}]`; `update_motorcycle` rejects it too. No aliases. To correct a wrong code, void the motorcycle and create a new one with the correct code. The original code remains reserved, including after void, so a pending event cannot bind to a different motorcycle.
- [ASSUMPTION] Admin can also unblock, and void refuses an open-shift motorcycle. No new dependencies or seed fleet records.

Tests: `backend/tests/test_shift_*.py` (events, guard, API, concurrency), `test_motorcycle_*.py` (fleet contract, audit, isolation and races) and `test_seed_defaults.py` (default grants and preserved revocations).


## Fleet B-05 (#103)

Motorcycle now carries nullable organizations.Center and revision. Management
accepts/filters center within actor scope; unassigned motorcycles require an
explicit all-center grant. Read-only metrics are supplied by fleet through
extensions.py hooks, as are additional accepted odometers and legacy-unblock
inspection guards. No fleet module is imported by shifts at module level. Code
and field-catalog snapshot stay unchanged; PATCH now accepts plate and center.
Severe blocks, PATCH and unblock advance revision. fleet handles nested history,
fuel and named clear-fault routes; see ../fleet/README.md. A named clearance locks
the same Motorcycle as shift.open and never removes another active blocker.
# B-06 critical producer (#104)

The existing severe-check MotorcycleBlockEvent is enqueued as a minimal notice cause
after commit. Its original status/flags/audit remain authoritative and are not
duplicated into a reported Incident. Publication checks current scope and appends
deduplicated B-07 intents; no broker/mail/storage I/O runs under Motorcycle locks.

## Nonblocking supply differences (#107)

After ordinary accepted close guards, append real B10 reconciliation frames inside
the existing savepoint; nonzero/unknown differences open one retained discrepancy
but never block close. Reviewed NEW close rolls back these effects. Post-store
publishes the actual supply frame. Late real HTTP acceptance/justification adds
authoritative frame facts to validation and invalidates an approval through its
existing history publisher, without reopening Shift or manufacturing FieldEvents.

## Operations dashboard source mode (#122)

`GET /shifts/?dashboard=operations` accepts the exact figure date/center filters
and `cohort=open|kilometres`. It is a minimal fleet observation, not whole-shift
or work/quadrant authority. `results` stays an empty array of the original DTO;
additive `dashboard_sources` holds paged `id,code,dashboard_km`. The standard
count and page links describe those source rows. Default list/detail reads retain
their existing whole-shift scope and original shape.

Each action independently requires one complete grant covering the compatibility
motorcycle and EVERY retained motorcycle-use center; split center grants cannot
combine. The open fleet cohort requires analytics.operations.read plus shift.read;
kilometres also requires motorcycle.read. An active use of an open shift counts
at the current cutoff without a date window. Kilometres sum ended uses in the
selected center whose shift opened in the local date window. Quadrant filters
are not applicable and return a coded validation error; figures instead report
quadrant_not_applicable with no source link. No work details are exposed.
