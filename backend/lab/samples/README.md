# Wolbachia samples (#117 / B-21)

## Void provenance (#425)

SampleSnapshot list and detail include nullable source-event `voided_at`,
`voided_by_name`, `void_reason_code` and `void_reason`. Nonvoided samples return
null for all four. Author names require strict `user.lookup` and its complete
Personnel scope pair; reasons retain the actual catalog code and captured text.
Names are resolved once per page; Reading/Bag provenance is preloaded for ordinary
and prevalence lists. Focused tests: `tests/test_sample_void_425.py`.

## Sample collection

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
Semantic hashes exclude `as_of`; method authority changes invalidate the
cursor for full bootstrap recovery. Source and receipt changes arrive in the
next full capture snapshot without invalidating its cursor. Future activation also participates in
`next_change_at`. Clients retain immutable local captures/outbox during recovery
and commit snapshot metadata inside the existing bootstrap/sync SQLite transaction.
Ingest/review remain authoritative and revalidate every original/current fact.

### Bounded capture candidates (#360)

Candidate bounds only reduce newly offered sources. They never shorten a
downloaded snapshot's offline validity or discard reconciliation facts. The app
shows downloaded rules; ingest/review revalidates every capture on the server.

Reading and Release candidates retain any effective own sample still awaiting
reception, regardless of age. Sources whose effective own samples are all received
leave the next snapshot. [ASSUMPTION] Unsampled sources use the current and previous
organization-local epi weeks, applied to original device time; there is no separate
sample-capture history window. Collection/replay has no new historical acceptance limit.

[ASSUMPTION] Downloaded Lot candidates reuse inventory's current active-supply and
nonexpired-lot predicates. Older live stock stays visible. Queries load only the latest observed
lot revision and earliest future revision. Only real future facts retain the
existing validity boundary; neither the weekly candidate cutoff nor lot expiry
expires a downloaded snapshot. Historical source validation/replay stays unchanged,
including expired lot provenance.

One query selects all receipts for samples created by the courier, independently
of reception age or candidate status. Current paired grants still apply. The
minimal `{sample_id,event_id,received_at}` facts remain available after the source
leaves the candidate window because the phone retains the corresponding samples.
Dropping an old receipt would restore delivery-pending status on the phone (R2-B1).

`tests/test_sync_capture_bounds_360.py` guards constant query counts with retained
source/task history, current owner/completion, and old live versus expired stock.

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

The optional `cohort_status` facet accepts `valid`, `positive`, `negative`,
`invalid`, `disputed`, `unreceived`, `missing_result`, `voided` and `unapplied`.
`valid` contains positive and negative samples only. Source void/unapplied states
take precedence; among effective samples, absence of reception precedes attempt
classification. The latest explicit attempt supplies the result. Missing attempts,
invalid and disputed results enter neither numerator nor denominator. Omitting the
facet includes the entire authorized cohort, including disclosed exclusions.

These date/cohort filters require the explicit dashboard flag and cannot combine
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
