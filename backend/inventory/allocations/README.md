# Courier supplies and biological write-offs (#107)

This package belongs to the existing inventory app and its one signed ledger.
Assignments are explicit custodians, separate from real storage Locations.
Plan preparation changes no stock. A signed actual receipt credits real released
custody; use, accepted returns and justified shrinkage consume that custody.
Declared returns have no receiving credit. Keep Q-R delivery variance separate
from the actual R-U-T-S reconciliation equation; missing receipt is not zero.

The adopted complete plan is recorded in the ignored issue107 activation packet.
Its five recommendations and six groups cover genuine release reservations,
transit evidence review, signed return acceptance, numeric lot write-off and
whole-Bag disposal, one concrete HTTP intent parent, current paired authority,
source/review/void, shift-close reconciliation and the sole history/supplies feed.
Source proof and physical custody never manufacture scientific eligibility.

Suggestions expose aggregate materials only; actual task/ownership/rule pins stay
private. Its query is required date and optional courier. Assignment/reconciliation
lists additionally apply center, courier, assignment and creation ranges; write-off
lists apply date/center/creation ranges/kind, without a fabricated Bag assignment.
Effective supply sources and their voids invalidate existing approved Shift history
through their authentic Assignment even when the source has no shift_id. The same
publisher retains the original FieldEvent/ReviewDecision cause and deduplication.

Read ../README.md, ../transfers/README.md, ../../lab/README.md and
../../../docs/api-conventions.md before changing these boundaries. The current
canonical Lab/result/recount interfaces are real prerequisites. #115 owns recount
execution and reuse; no terminal outcome is inferred from a missing request.

Tests are owned by test_inventory_allocations_b_10.py and the genuine whole
test_inventory_allocations_migrations_107.py owner. Pure checks and collection
do not execute PostgreSQL guards, migrations, HTTP or concurrency bodies.

## Allocation follow-ups (#357)

Piece selection reuses `GET /locations/{id}/stock/?lot=<UUID>` with exact optional
`piece_id`, stable `ordering=piece_id` and ordinary server pagination. Rows expose
the real Piece UUID and exact `unit_version_id`; Piece has no human label/code.
Physical stock and outstanding release reservations remain distinct. The plan
writer checks selected piece availability under the existing Organization arbiter,
with batched identity reads and four aggregate custody/reservation queries for
the entire plan. A stale/reserved selection returns the existing coded 409
`inventory_state_conflict` / `supply_insufficient_stock` without saving a partial plan.
The owner default remains that planning reserves no pieces: only an actual release
holds a reservation. A revision excludes its own assignment's reservations from
this availability check; another assignment's outstanding reservation still blocks it.

`POST /write-offs/{id}/void/?kind=lot|bag` takes `command_id`, `reason_code` and
`reason`, rechecks the original current paired scope, and appends one immutable
`WriteOffVoid` per original execution. It retains the original fact and saved
execution response. Matching command replays return the existing correction;
another command against a corrected record conflicts. Reasons use the existing
catalog resolver and B10 minimum 10-character note validation. Reads add
`is_voided`, `voided_at`, `voided_by`, `voided_by_name`, `void_reason_code` and
`void_reason`. The list hides corrections by default; `include_voided=true`
includes their originals, with all filtering/counting/paging still server-side.

The documented default is exact accounting compensation for lot corrections:
one `StockOperation.write_off_void` credits the original location, lot, piece,
unit and quantity under the same inventory lock. Deferred database guards require
the same organization/author/hash/source and exactly that inverse movement.
A physical Bag disposition correction is audit-only: the original disposition
continues to make material unavailable, and no stock operation is allowed.
The new unique links enforce one correction and one compensation, while the
organization/command uniqueness enforces idempotency. No broad search index was
added. Metadata DDL fails fast after 2 seconds; the existing stock check/FK are
validated separately and the nullable compensation link uses a concurrent unique
index. Reverse migration refuses once correction facts exist.

Migration `0016_allocation_followup_guards.py` installs deferred row triggers on
every stock operation and movement insert, including unrelated inventory writes.
An ordinary operation returns immediately when `write_off_void_id` is null; an
ordinary movement first performs an indexed lookup of its operation, then returns.
A lot void inserts one audit, operation and movement, so the deferred exact-source
and inverse-leg validation runs three times at commit, each with indexed source
lookups and a count/existence check of that operation's movements. A Bag audit
runs once and checks that no stock operation exists. This is fixed work per row,
not a scan of the whole stock ledger; ordinary bulk movement inserts still pay
one trigger invocation and operation lookup per row.

Reconciliation exposes `discrepancy_code` alongside its existing discrepancy UUID.
Courier discrepancies are genuine `SupplyDiscrepancy` rows, not facility transfer
discrepancies; no fake Transfer or receipt is created. Their collision-free code
is `SD-` plus the complete immutable UUID in lowercase hexadecimal. This explicit
default also addresses old rows without rewriting immutable history.
`GET /supply-discrepancies/?code=<code>` and detail reads require current
`inventory.reconcile` over the real assignment's complete paired scope. They are
read-only, support the existing assignment/date/courier/center/creation filters,
`status=open|closed`, stable creation ordering and server pagination. `closed`
means a justification exists for the exact current reconciliation frame; a later
frame reopens the projection. The web uses `/inventory/discrepancies/<code>` for
both open and closed courier records.

The follow-up tests compare one versus three voided write-offs and piece-plan
lines, and one versus two discrepancies, to reject per-row query growth. They
also cover exact compensation/idempotency, retained command replies, reason
validation, permission/tenant boundaries, reserved pieces, SQL immutability and
the existing genuine Bag disposal's continued physical-material block.
