# Wolbachia samples (#117 / B-21)

This module extends the existing Lab app and canonical Reading, Lot and Release
identities. It never creates a parallel release model or inventory ledger.

`sample.collect` schema1 preserves a client UUID, organization-reserved human code,
the delivered `sample-origin` item, exact verified Wolbachia-capable LabMethodVersion,
one typed `source_ref` (`reading`, `lot` or `release`), GPS and both source clocks.
Reading/release collection belongs to its authentic source author. A lot reference
is scoped provenance, not proof of courier custody. Current paired sample.collect
and field_event.sync authority precedes dependency diversion and replay.

Reception and result commands retain immutable UUID receipts and exact replies.
Replay rechecks the current action and actual source pair before returning a saved
reply. Results require a real reception. Invalid/disputed results have no binary
value; only an explicit valid positive/negative enters analytical inputs. A repeat
must name the latest invalid/disputed attempt; valid history cannot be silently
replaced. No tested denominator means unknown. These are input facts, not an assay
protocol, biological approval or an establishment declaration.

Methods use the existing Lab owner, with explicit `supports_wolbachia`. No method,
procedure, result threshold or verification is seeded. Collection retains historical
method/catalog proof; acceptance also checks current source and method safety.

## Courier capture download (#139 / P20)

Bootstrap and ordinary sync changes include the optional nullable root
`sample_capture` snapshot. Legacy omission or null means unavailable and clears
previous positive capture configuration. It is not a CourierChange section or a
second transport. Current self `field.bootstrap`, `field_event.sync` and
`sample.collect` grants cover every actual center/quadrant pair; no Lab read grant
is added. Methods are minimal verified/current Wolbachia-capable pins. Sources are
real own effective Reading/Release IDs or scoped Lot IDs with their genuine version;
lot provenance never claims courier custody or stock consumption. No result or
procedure is exposed by this capture projection.

The schema1 snapshot carries owner IDs, stable `version`, observation `as_of`,
nullable genuine future `valid_until`, `methods`, `sources` and minimal own
`receipts: [{sample_id,event_id,received_at}]`. A receipt exists only after the real
Lab command; it can clear an exact local reception reminder without inventing a
result. Origins and their Other/photo policy use the existing archived catalog.
The prepared frame binds owner, captured grants/configuration, clock and payload.
Semantic hashes exclude `as_of`; source/method/receipt changes invalidate the
cursor for full bootstrap recovery. Future activation also participates in
`next_change_at`. Clients retain immutable local captures/outbox during recovery
and commit snapshot metadata inside the existing bootstrap/sync SQLite transaction.
Ingest/review remain authoritative and revalidate every original/current fact.

`tests/test_sample_capture_139.py` owns genuine source/method consumption, exact
self/paired scope, prepared-frame isolation, stable observation hashes, future
boundaries, receipt proof and cursor recovery. PostgreSQL CI executes those proofs.

HTTP commands use the existing Lab transaction: sorted authentic Users, actor
Device/Session/Pair, known FieldEvents, Organization NOWAIT, courier TRY, domain.
Sync/review keep their existing outer lock owner. In-review ingest creates no
Sample, reception or attempt. Source correction uses the existing record.void;
reception/result dependents block it rather than losing history. Reasons require
10 visible characters and at most1000 stored characters for every reason code.

All rows are tenant-scoped and insert-only in ORM and PostgreSQL. Selectors apply
current paired scope before filters/count/page. Optional private evidence uses the
existing FieldEvent upload parent and grants no new download capability.

Owning acceptance tests: `tests/test_lab_samples_b_21.py`. API documentation:
[API conventions](../../../../docs/api-conventions.md) and
[sync](../../../../docs/sync.md).

## Prevalence drill-down (#122)

`GET /api/v1/wolbachia-samples/?dashboard=prevalence&date_from=YYYY-MM-DD&date_to=YYYY-MM-DD`
uses the same population as `/api/v1/dashboards/prevalence/`. The inclusive local
date window is required and limited to 366 days. Optional `center` and `quadrant`
filters intersect. Both `sample.read` and `analytics.wolbachia.read` must cover the
retained sample and its real reading, lot or release source; each action needs one
complete paired grant. Foreign or inaccessible area filters return `404`.

The optional `result_status` facet accepts `valid`, `positive`, `negative`,
`invalid`, `disputed`, `unreceived`, `missing_result`, `voided` and `unapplied`.
`valid` contains positive and negative samples only. Source void/unapplied states
take precedence; among effective samples, absence of reception precedes attempt
classification. The latest explicit attempt supplies the result. Missing attempts,
invalid and disputed results enter neither numerator nor denominator. Omitting the
facet includes the entire authorized cohort, including disclosed exclusions.

These date/result filters require the explicit dashboard flag and cannot combine
with `pending_result=true` or `include_voided=true`. Ordinary sample reads retain
their existing filters, permissions and response shape. Drill-downs retain normal
code/search/ordering and page filters; these additional user filters narrow the
returned cohort. Reads describe current facts and are not frozen report snapshots.

UIEB shipments (#118) consume this same canonical sample, including release-backed
collections. `source_ref` is `{kind: reading|lot|release, id: UUID}`; there is no
separate identity writer or inventory reception-location assumption. Shipment
selection checks one current paired grant over the retained sample context and
its actual source. Snapshots retain original origin/method/source pins, GPS,
collector and clocks. Pre-#117 identities and issued shipment snapshots are
retained by the additive migration; no historical method verification is invented.
