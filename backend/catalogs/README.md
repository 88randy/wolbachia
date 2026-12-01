# catalogs

Per-organization option lists (incident reasons, removal reasons, the motorcycle checklist...) that admins edit and phones download. Issue #3. Contract: [`docs/api-conventions.md`](../../docs/api-conventions.md) (rows "Catalog items" and "Field snapshots").

## Server table queries (#224)

Catalog lists search/order `slug`, `label_es`, `label_en`; item lists search
`code`/both labels and order those fields plus `sort`, `created_at`, `usage_count`.
`is_active=true|false` is strictly validated; omission keeps active and inactive
items visible. Every item ordering keeps Other last among matching rows and every
list adds `id` for stable ties before paging. Counts retain historical references;
reads never bump revisions. A filtered list does not reduce the complete active
non-Other id set required by reorder. Field snapshots/availability are unchanged.
Exact queries and errors: [configuration table contract](../../docs/api-conventions.md#configuration-table-queries-224).
Focused evidence: `tests/test_table_queries_224.py` catalog/item cases; existing
`test_catalog_reorder.py` retains the atomic revision/full-set invariants.

## Rules of this app

- Catalogs and items are configuration, not records: nothing is deleted. An item is **deactivated** (old records keep showing it) and can be **reactivated**.
- Every catalog that is open ends with the fixed "Other (specify)" item (`is_other`). The database guarantees one per catalog and that it stays active (`CheckConstraint`); the service answers `409 other_item_cannot_be_deactivated`. Its labels/icon/order/photo flag are protected too (`409 other_item_protected`). It is always listed last, whatever its `sort`.
- Catalogs are created by the seed (`catalogs/seeds.py`), so there is no `POST /catalogs/`. OP01 confirms the nine launch catalogs; the additional #80 void-reason catalog is retained under decision 91.
- `code` identifies an item and never changes (lowercase; `other` is reserved for the seed). Reordering uses conditional `POST /catalogs/{slug}/items/reorder/`; individual `PATCH {sort}` remains supported; `sort` is 0 to 10000 and an exhausted automatic order answers `sort_exhausted`.
- Limits: 200 active items per catalog (`409 catalog_item_limit_reached`, also when reactivating); `icon` is a token `^[a-z0-9-]+$`.
- `label_en` may be blank: clients fall back to `label_es`. Labels are data, the only user-facing text the API returns.

## Conditional availability (#280)

Existing activate/deactivate actions accept optional `{version: nonnegative integer}`.
Bodyless callers and an omitted version retain unconditional behavior. A supplied
version must match the Catalog revision under the existing Catalog→item lock,
before any mutation or no-op. Stale intent returns `409 catalog_version_conflict`
without changing state, authorship, timestamps or revision, even when the target
state already matches. A matching repeated action remains a no-op.

Availability and update responses retain the exact locked Catalog object; create
already assigns it. Their `catalog_version` therefore belongs to that write, not
a later writer between service return and HTTP serialization. Read projections
still report their same-read revision. This integer is separate from the field
snapshot content hash, whose contract is unchanged. Conditional Undo must send the
version returned by its original write; checking state or reading before an
unconditional inverse action cannot prevent the two-editor ABA race.

Existing action permissions and object/organization lookup precede payload
validation. Fixed Other, active-item capacity, audit metadata, default grants and
historical references retain their existing rules. No model or migration changes.
Evidence: the focused availability group in `tests/test_catalog_services.py`,
HTTP wiring in `tests/test_catalog_api.py` and real lock-wait/post-service response
barriers in `tests/test_catalog_availability_concurrency.py`. PostgreSQL execution
requires the existing isolated CI database; collection alone does not prove these
transaction boundaries.

## Layout

| File | What it does |
| --- | --- |
| `models.py` | `Catalog`, `CatalogItem` and their constraints |
| `services.py` | `create_catalog_item`, `update_catalog_item`, `deactivate_catalog_item`, `activate_catalog_item` (lock the row; `FieldValidationError` for a taken code) |
| `selectors.py` | `list_catalogs`, `build_catalog_snapshot` |
| `permissions.py` | Permission codes of this app |
| `seeds.py` | `seed_default_catalogs`: the default catalogs, void and ovitrap lifecycle reasons (`OPEN_CATALOG_ITEMS`) and the "Other" item |
| `views.py`, `serializers.py`, `urls.py` | Thin DRF layer; nested routes by regex prefix (no extra dependency) |

## Snapshot

`GET /api/v1/field/catalog/` returns active items and the non-voided fleet (`motorcycles`, including blocked motorcycles with their reason, #72), plus a `version` hash that is also the `ETag` (`core/snapshots.py`). It changes when any label, order, flag, active state or fleet content changes. The same hash is sync `catalog_version`; the snapshot keeps `catalog.read` for this compact organization configuration.

## Motorcycle change reasons (#389)

`motorcycle-change-reason` (#389 part 2) is an open organization catalog seeded
with `breakdown`, `flat_tire` and protected `other`. The change handler requires
a note for `other`. Migration `0007` adds missing choices for existing organizations
under the seed lock order, preserving edited labels/activity and retaining choices
on reverse because immutable events can reference their codes.

## Void reasons (#80)

`void-reason` is open and seeded for every existing and new organization: `data-entry-error`,
`duplicate-record`, `wrong-location`, plus the enforced `other`. **[PENDING] client/entomologist**:
the final item list. Seeds use `get_or_create` by code and preserve admin labels and inactive
states. The existing generic field snapshot includes this catalog automatically. Void storage
keeps the immutable item code rather than a foreign key; deactivation never rewrites old voids.


## Launch metadata (#99)

Admin item projections expose `protected` (fixed Other), integer `usage_count` and
compatible `in_use = usage_count > 0`. Correlated Subquery counts (Coalesce to zero)
sum MotorcycleCheck FKs and, for void-reason, every organization-scoped model with
void_reason_code. Historical references count even after item deactivation; no
per-item queries or join multiplication. Lists select_related both authors.
Reads include created_by/created_by_username and nullable deactivated_at,
deactivated_by/deactivated_by_username. Seed authors are null. Deactivation records
the request actor and time; activation clears both. Repeated state actions are no-ops. Inactive items remain
readable in admin lists/details; deactivation never rewrites their labels or
history. Field snapshots continue to omit inactive choices and retain Other last.

The closed motorcycle-check-item list seeds brakes, tires, lights, horn, mirrors,
fuel. The closed ovitrap-finding list seeds intact, dry, damaged, missing. They
contain actual choices at launch, never an empty checklist. **[ASSUMPTION]** These
concrete initial safety/finding codes implement OP01's required nonempty lists;
the program entomologist should validate labels/content before pilot. Reruns use
get_or_create and preserve labels, order and deactivation. The seven OP01 open
catalogs keep fixed Other; #80's additional open void-reason remains unchanged.


## Seed/request lock order (#99, adversarial round 2)

The mutating seed is one transaction, including standalone seed_default_catalogs
calls. It first locks Organization with select_for_update(no_key=True), then
locks each Catalog with select_for_update() before checking or inserting any of
that catalog's items. Closed launch items, open-list Other and void-reason seed
items all follow this order. Nested organization seeds retain NO KEY UPDATE;
they must not upgrade it to FOR UPDATE. Read-only dry-run planning does not write
items or acquire mutation locks.

The seed's order is Organization NO KEY UPDATE -> Catalog FOR UPDATE -> item
reads/inserts. create_catalog_item also locks Catalog before item existence checks
or inserts. Its deferred Organization KEY SHARE remains compatible with the seed's
NO KEY UPDATE. If the request wins first, the seed waits on Catalog and retains the
committed item's labels/state. If the seed wins first, the request waits on Catalog
before it can query or insert a duplicate code; after the seed commits it returns
400 validation_error with fields.code duplicate_code. The seed's deferred Catalog
FK check cannot wait on a Catalog lock held by a request already waiting on the
seed's uncommitted unique-index entry.

Regression: tests/test_organizations_b_01.py::
test_closed_catalog_seed_and_same_code_request_finish_without_deadlock. Two real
PostgreSQL connections rendezvous at a barrier after the seed inserts brakes but
before commit. A third connection waits for pg_blocking_pids to confirm the request
is blocked by that seed, then releases the seed commit. Both operations must finish,
the request reports duplicate_code, and exactly the original seeded item remains.
There are no sleeps; bounded barrier/event waits and session lock_timeout guard
failure. This test requires PostgreSQL and is not executed in the Docker-blocked
agent environment.

References: [Django row locking](https://docs.djangoproject.com/en/5.2/ref/models/querysets/#select-for-update),
[PostgreSQL blocking-session inspection](https://www.postgresql.org/docs/18/functions-info.html#FUNCTIONS-INFO-SESSION).
No new dependency, API/schema shape, migration or void-reason validation change.

## Offline finding history (#111)

CatalogSnapshot archives exact delivered content by organization/version hash,
with author/timestamp, ORM immutability and SQL UPDATE/DELETE guard. The selector
build_catalog_snapshot stays pure; history.remember_catalog_snapshot is called
by GET /field/catalog/ before its response, including 304. Ovitrap handlers resolve
choices/labels/Other flags from that submitted version. Pre-archive hashes review
without effects. Retained deactivated choices review, never bind to a new identity.
Seeds add closed-house/absent/destroyed and protected Other to ovitrap-finding, plus
paddle-type (standard + Other), preserving administrator labels and deactivations.


## Lifecycle reasons (#112)

Seeds reuse replacement-reason/removal-reason and add relocation-reason with the
protected Other. Findings add abandoned/removed; each skips the egg question and
can reserve the unique lifecycle incident marker. Exact archived reason resolution
reuses ovitraps.findings; get_or_create preserves labels and inactive history.
