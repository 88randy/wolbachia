# Field sync API (`POST /api/v1/field/sync/`)

## Field event notifications (#49)

Root bundle 3 adds `notifications` (producer schema 2) to bootstrap and changes.
Bootstrap rows use the existing inbox projection (`id`, `kind`, `code`, `params`,
`created_at`, `read_at`, `object_ref`). Deltas use the existing CourierChange wrapper
with `resource_type=notification` and `action=upsert`, including new read receipts.
Bootstrap includes every unread row plus rows created within the preceding 30 days
(inclusive cutoff, `NOTIFICATION_RECENT_DAYS`), measured from the bundle's `now`.
Older read history stays available through the paged web inbox. Only notifications
with a `field_source` publish creation/read deltas, and only when the recipient has
an unended, unrevoked device session in the same organization on an unrevoked phone.
Supervisors without a phone retain their web inbox and applicable critical email.
The feed belongs only to the authenticated recipient and organization, applies current
notification/capture paired grants before LIMIT and reauthorizes every source context.
Messages and object references use the same batched safe projection as the web inbox.
An authored out-of-scope rejection is still an owned coded verdict; its target identity
is independently redacted. Notifications from other recipients never enter a page.

Old-schema cursors require the existing `invalid_cursor` full bootstrap recovery;
after upgrade, a cursor issued before a notification's commit receives that commit
and subsequent read state through the recipient sequence. Final/no-pull has an empty
notifications list. No new phone storage or screen is implemented by this contract.
See [the source audit, generation and channels](field-event-notifications.md).

Issue #5. The phone records events offline (decision 2) and uploads them in **sync batches**. One request uploads the batch and pulls what changed for the phone. Code: `backend/field_sync/` (pipeline, registry, `record.void`) and `backend/reviews/` (review items). Contract conventions: [`api-conventions.md`](api-conventions.md). Terms: [`glossary.md`](glossary.md).

## Wolbachia sample collection (#117 / B-21)

`sample.collect` schema1 takes `{sample_id,code,origin_code,method_version,
source_ref:{kind,id},other_text?,evidence_ids?}`. Source kind is exactly reading,
lot or release, resolving canonical OvitrapReading, inventory.Lot or releases.Release.
The UUID is the canonical QR identity and code is organization-reserved human text.
Location is retained from envelope GPS; normal shift checks and both clocks remain.
Reading/release authors must match the authentic collector; a lot reference is
scoped source provenance, not courier custody or stock consumption. Source chronology
must precede sample capture. Center/quadrant derive from the actual source, including
genuinely center-only lots. Current paired sample.collect AND field_event.sync apply
before causal diversion and exact replay. No alternate transport/history feed exists.

Origin comes from the declared archived sample-origin catalog; Other requires
other_text. Exact verified, named Wolbachia-capable LabMethodVersion and original
verification must already exist at device_time; current method/source validity is
also checked. No missing original proof is manufactured by later configuration.
Optional evidence IDs use the existing private FieldEvent parent and verified
owned exact-source binding. Downloads require current sample.read and, for an
in-review source, review_item.read on the same source vector.

| Code | Meaning |
| --- | --- |
| `sample_inaccessible` | Rejected: unknown, foreign or currently unauthorized source/method/reference. |
| `sample_configuration_unavailable` | Review: no genuine original active origin/named verified Wolbachia method proof. |
| `sample_source_unavailable` | Rejected: source is ineffective or cannot precede the captured collection. |
| `sample_state_conflict` | Rejected: reserved sample UUID/code or incompatible immutable command identity. |
| `sample_evidence_required` | Review: declared private evidence is not yet verified for this source. |
| `sample_void_blocked` | Rejected: retain real reception/result or upstream-source sample dependents. |

New in_review sources create no operational sample, receipt or attempt. Canonical
review acceptance checks exact original method/origin/source observations and current
author/reviewer authority before one sample and the existing effect receipt. Original
ingest status/hash/rule/catalog pins and both timestamps remain unchanged. Missing
original configuration cannot later be treated as an approved assay.

HTTP reception/results reuse the existing Lab lock owner. Sync/review prepare real
source Users/FieldEvents before Organization NOWAIT and courier TRY, then domain
and sorted Uploads; no network/storage/mail occurs under locks. Source void uses
the existing reasoned record.void and preserves dependents. No DELETE or result
overwrite is introduced. See [the sample HTTP contract](api-conventions.md#wolbachia-samples-117--b-21).

P20 uses the optional nullable root `sample_capture` snapshot in bootstrap and
ordinary sync `changes`, not a new CourierChange kind. Schema1 carries
`organization_id,user_id,version,as_of,valid_until,methods,sources,receipts`.
Actual paired `field.bootstrap`, `field_event.sync` and `sample.collect` scope
precedes every source and minimal own receipt. Methods expose exact verified
version/verification IDs, capability, labels, revisions, hashes and original
clocks without procedure/results. Reading/Release sources retain authentic
collector/event/device clocks; lot sources retain a real LotVersion without
asserting custody. The minimal reception proof is `{sample_id,event_id,received_at}`
from a genuine own SampleReceipt, never a sync acknowledgement or assay result.
Origins remain in the existing archived sample-origin catalog.

The captured frame rejects owner/grant/generation/clock/payload replacement.
`as_of` is excluded from semantic version, scope and ETag hashes. Known future
source/method activation bounds `valid_until` and the common `next_change_at`.
Method authority changes invalidate old cursors; bootstrap recovery preserves
immutable captures and the transactional outbox. Candidate and receipt changes
refresh on ordinary pulls. Candidate cutoffs and lot expiry never shorten the
validity of an already downloaded snapshot. Reading/Release sources with pending
effective own samples remain available regardless of age. [ASSUMPTION] Reading/Release
sources without a sample use the current and previous local epi weeks. One own-receipt query
retains every reception of this courier's samples, without a reception-time or
visible-source cutoff; the phone still needs these facts for retained samples.
Missing/null legacy
snapshots clear cached positive capture facts. Snapshot metadata is persisted
inside the existing bootstrap/sync SQLite transaction. No extra read grant,
command endpoint, scientific default, queue kind or migration is introduced.

## Request

The reserved eligibility section now has one typed version1 producer (#101).
It exposes only self qualification/action/real pair, minimal pins, coded blockers,
validity/next_change_at and an opaque genuine assessment receipt, without scores,
evaluation reasons, HR or evidence. Both field.bootstrap and field_event.sync
cover the same context before feed LIMIT/count/hash. This is qualification, not
release permission, scientific certification or proof that physical work occurred.
Root2/history7/supplies1 and every old history branch remain unchanged.

Only genuine DeviceBearer views propagate server-owned publication context and
observed session/pair into the prepared writer. Current account authority precedes
Org/courier locks and304. Cookie/forced/unbound and final/no-pull mint no receipts.
One per-context semantic cache supplies both builders; selectors/producers neither
write nor acquire late locks. Due expiry refreshes actual bootstrap/changes without
another business write; next_change_at takes the earliest rule/qualification boundary,
without request-time/token-only churn. Historical pair IDs are scalar, and retained
subject/provenance does not reconstruct a dissociated Session.user.

`POST /api/v1/field/sync/` with `Authorization: Bearer <access>` only (a web session cookie is `401`). Permission `field_event.sync` (courier). The organization is the one the token is pinned to.

```json
{
  "device_id": "uuid",
  "sent_at": "2026-11-03T15:00:00Z",
  "cursor": "opaque, optional",
  "events": [
    {
      "id": "uuid generated by the phone",
      "type": "ovitrap.check",
      "schema_version": 1,
      "device_time": "2026-11-03T14:41:10Z",
      "payload": {},
      "shift_id": "uuid | null",
      "gps": { "lat": 19.43, "lng": -99.13, "accuracy_m": 8.5 },
      "rules_version": "hash of the rules snapshot the phone used",
      "catalog_version": "hash of the catalog snapshot the phone used",
      "manual_capture": false,
      "voids_event_id": "uuid | null (only for record.void)"
    }
  ]
}
```

- `sent_at` is the **phone's clock at send time**. The server compares it with its own clock to measure skew.
- `events` may be empty: that is a pure pull.
- `payload` is a JSON object, at most 32 levels deep, without `\u0000` characters, lone surrogates or non-finite numbers (`1e400`). Its content belongs to the event type's handler.
- `sent_at` must fall between 2020-01-01 and 2100-01-01 (UTC), else `400 validation_error` on `sent_at` (`out_of_range`). An event's `device_time` outside the same range rejects only that event (`invalid_payload`, `device_time: out_of_range`). Version tokens and the cursor cannot contain lone surrogates.
- The envelope is validated as a whole (`400 validation_error`, `fields` like `events.3.type`): a batch with a malformed envelope is refused and nothing in it is stored. The phone parks the identified events as local error when a fields key names events.N or events.N.field, releasing the rest because none were ingested. If no valid event index is provided, the whole batch is parked. A sent_at error pauses sending until the clock is fixed.

## Response `200`

```json
{
  "server_time": "2026-11-03T15:00:02Z",
  "results": [{ "id": "uuid", "status": "accepted | rejected | in_review", "code": "accepted", "params": {} }],
  "changes": {
    "cursor": "opaque",
    "reviews": [
      { "id": "uuid", "event_id": "uuid", "kind": "rejected | in_review", "code": "...", "params": {}, "created_at": "..." }
    ],
    "catalog_version": "hash",
    "rules_version": "hash",
    "has_more": false
  }
}
```

- `results` has one entry per event, **in request order**. `code` is `accepted` for accepted events. The phone shows plain-language text from `packages/i18n` (keys `sync.result.<camelCase code>`); the API never returns user-facing text.
- `changes.reviews` are the courier's own review items (rejected or in-review events) after `cursor`. Send the returned `cursor` in the next request. `has_more: true` means "pull again now" (a long backlog is paged, `API_CURSOR_PAGE_SIZE`, default 100). **Deviation from the issue contract:** `has_more` was added; without it the phone cannot tell a full page from the end.
- `changes.catalog_version` and `changes.rules_version` are the `version` hashes of `/field/catalog/` and `/field/rules/`. When one differs from the phone's, it downloads that snapshot (`If-None-Match`).
- Every normal page repeats the optional nullable root `changes.open_shift`, including empty pages; see [lost-shift recovery](#lost-shift-recovery-383). Final/revoked no-pull pages return null.
- The nine domain arrays and root `changes.capture_context` are specified in [bootstrap and projection recovery](#bootstrap-and-projection-recovery-b-13-110) and [paired current capture context](#paired-current-capture-context-289); they do not change event verdicts.
- The phone validates the 200 shape before applying it. A malformed response retries with backoff; missing per-event results become transient failures, while valid results and cursor bookkeeping commit atomically.
- A **final upload** (below) answers with `X-Session-Revoked: true` and an empty `changes` (`cursor`, versions `null`).

## Batch errors (error envelope)

| Status | `code` | When |
|---|---|---|
| `400` | `validation_error` | Invalid envelope, `device_id`, `sent_at`, UUID, etc. (`fields` says where). `fields.sent_at` with code `out_of_range`: the phone's date and time are wrong. **For the app (#6):** ask the courier to fix the device date and time; nothing is lost, the events stay in the outbox and are sent after the fix |
| `400` | `invalid_cursor` | The cursor was not issued by this server for this organization and user, or was edited |
| `400` | `parse_error` | Body is not JSON (or is nested beyond what the parser can follow) |
| `401` | `not_authenticated`, `invalid_token`, `token_expired`, `session_revoked` | No bearer token, bad or old token, revoked session outside the final upload |
| `403` | `device_mismatch` | `device_id` is not the device of the session |
| `403` | `permission_denied`, `no_active_membership` | Missing `field_event.sync`; `X-Organization` names another organization |
| `413` | `payload_too_large` | `Content-Length` over `SYNC_MAX_BODY_BYTES` (checked before the body is read), more than `SYNC_MAX_EVENTS` events, or Django's own body limit |
| `429` | `throttled` | Rate limit per device, with `Retry-After` |
| `429` | `sync_in_progress` | Another batch of the same courier is running; nothing waited. `Retry-After` says when to retry (`SYNC_RETRY_AFTER_SECONDS`) |

A failed request leaves nothing behind (and gives a final upload back).

### What the phone does after a batch error

| Error | Recovery |
|---|---|
| `invalid_cursor` | Drop the cursor and send the request again without it. The server returns the whole backlog from the start; the phone deduplicates review items by `id`. Events in that request were not ingested, so resend them too. |
| `payload_too_large` | Split the batch (fewer events per request) and send the parts one after the other. |
| `sync_in_progress` or `throttled` | Wait `Retry-After` seconds and send the same batch again (event ids make the retry safe). |
| `device_mismatch`, `session_revoked`, `invalid_token` | Not retryable with the same session: sign in again. |

## Per-event codes

| `status` | `code` | `params` | Meaning |
|---|---|---|---|
| `accepted` | `accepted` | `{}` | Stored and applied |
| `rejected` | `unsupported_event_type` | `{type, schema_version}` | No handler for the type |
| `rejected` | `unsupported_schema_version` | `{type, schema_version}` | The type exists, not at that version |
| `rejected` | `invalid_payload` | `{fields: {<field>: [<code>]}}` | The handler's serializer failed, `voids_event_id` on a non-void event, a NUL character, or nesting deeper than 32 levels |
| `rejected` | `event_payload_too_large` | `{max_bytes}` | Payload over `SYNC_MAX_EVENT_PAYLOAD_BYTES` |
| `rejected` | `rejection_quota_exceeded` | `{retry_after_seconds}` | **Not stored, retryable.** The device daily rejection quota is full. Retain the evidence in the outbox/quarantine and resend after this many seconds (also `Retry-After` on the `200` response) |
| `rejected` | `event_id_conflict` | `{}` | The id is already used by another organization, device or user. Nothing is stored and nothing is revealed |
| `rejected` | `void_target_not_found` | `{voids_event_id}` | The event to void does not exist, is of another organization (same answer, no leak), is a rejected event or a void event |
| `rejected` | `void_target_not_owned` | `{voids_event_id}` | The event to void was sent by another user |
| `rejected` | `void_reason_code_unknown` | `{fields: {reason_code: ["void_reason_code_unknown"]}, voids_event_id}` | Code not found in the target organization's `void-reason` catalog (also foreign codes or a missing catalog) |
| `rejected` | `already_voided` | `{voids_event_id}` | The event to void is already voided |
| `rejected` | `shift_already_open` | `{shift_id}` | `shift.open` while the courier already has an open shift (the phone shows that one) |
| `rejected` | `motorcycle_unknown` | `{}` | `shift.open` or `fuel.load` names an unknown, foreign, voided or out-of-scope motorcycle |
| `rejected` | `motorcycle_blocked` | `{reason}` | The motorcycle is blocked (`severe_check`, `service_overdue` or `out_of_service`) |
| `rejected` | `motorcycle_in_use` | `{}` | The motorcycle is in another open shift (a motorcycle is in at most one open shift; checked after `motorcycle_blocked`) |
| `rejected` | `center_inactive` | `{}` | The motorcycle belongs to a deactivated center (checked after `motorcycle_in_use`, under a shared lock on the center row) |
| `rejected` | `odometer_out_of_range` | `{odometer_km, max_km}` | The odometer is above 999 999 km |
| `rejected` | `shift_not_open` | `{shift_id}` | `shift.close` of a shift that does not exist, is another courier's or is closed; `track.segment` of a shift that does not exist or is another courier's; or any event naming a shift that does not exist or is another courier's |
| `rejected` | `shift_event_not_voidable` | `{}` | `record.void` of a `shift.open` or `shift.close` |
| `rejected` | `shift_not_observed` | `{shift_id, decision_id}` | `shift.observation_reply` for a shift that does not exist, is another courier's or another organization's, or whose named decision is unknown or not an `observe` (one answer for all, nothing leaks) (#444) |
| `rejected` | `observation_superseded` | `{shift_id, decision_id}` | `shift.observation_reply` to an observation that is no longer the shift's latest decision (a newer observe or an approve exists); the phone shows the current observation (#444) |
| `rejected` | `track_segment_not_voidable` | `{}` | `record.void` of a `track.segment`: a track is an observation, its author cannot remove it (#370) |
| `rejected` | `privacy_notice_outdated` | `{version}` | `privacy.notice_acknowledge` of a version that is not the current one. **Final**: the phone drops the queued acknowledgment and shows the current notice (#120) |
| `rejected` | `privacy_notice_not_configured` | `{version}` | `privacy.notice_acknowledge` when the organization has no effective notice (final) |
| `rejected` | `privacy_notice_purpose_unknown` | `{version}` | The consents name a purpose the notice does not list (final) |
| `rejected` | `privacy_notice_event_not_voidable` | `{}` | `record.void` of a `privacy.notice_acknowledge`: a receipt is insert-only evidence |
| `in_review` | `void_reason_code_deactivated` | `{}` | Code exists in the organization but was deactivated after the phone snapshot; target stays intact for supervisor acceptance (#22) |
| `in_review` | `clock_skew` | `{skew_seconds, threshold_seconds}` | The phone's clock is off (see below) |
| `in_review` | `odometer_decreased` | `{previous_km, odometer_km}` | A close below the open reading, or an open below the highest reading ever recorded; source values retained without changing Shift lifecycle |
| `in_review` | `severe_check` | `{motorcycle_code}` | `shift.open` with a `severe` checklist result: the shift opens and the motorcycle is blocked |
| `in_review` | `captured_after_shift_close` | `{shift_id}` | An event captured after its shift closed (original source is retained; operational effects roll back) |
| `in_review` | `final_upload_after_revoke` | `{}` | The event came in the final upload of a revoked session |

Handlers of each epic may add their own codes (`EventRejected(code, params)`, `EventNeedsReview(code, params)`); each new code needs its `packages/i18n` key and a row here.

## Guarantees

- **Idempotent.** The event `id` is the primary key. The same id again (also concurrently, also twice in one batch) returns the stored result and creates nothing. Each event runs in its own savepoint: the `INSERT` is the arbiter of a race, and the loser's domain writes roll back with its savepoint. The same id with other content returns the stored result and logs a warning (`payload_sha256` differs). Two couriers (or organizations) that share an id are arbitrated by the primary key and the savepoint, like any duplicate; there are no per-id locks (decision 72). The whole batch transaction runs with `SET LOCAL lock_timeout` (`SYNC_LOCK_TIMEOUT_MS`): an insert that waits too long for another batch's uncommitted row with the same id (`lock_not_available`), or a deadlock between two such batches that share ids in opposite order (`deadlock_detected`), rolls the batch back and answers `429 sync_in_progress`. The phone retries the same batch, which is safe because of the event ids; on the retry each shared id resolves to one `accepted` and one `event_id_conflict`. An id stored by another organization, device or user is `event_id_conflict`.
- **One batch per courier at a time.** Batches of one (organization, user) are serialized with a PostgreSQL advisory transaction lock that is *tried*, never waited for: a second batch (for example from another phone of the same courier) is answered `429 sync_in_progress` with `Retry-After` at once, so a burst of retries cannot exhaust workers or connections (decision 71). The pull of `changes` runs inside the same locked transaction. Inside a batch, events are processed in `(device_time, id)` order (a void sent before its original in the array still works). An event older than the last accepted one is still processed: offline is normal.
- **Partial batches.** An invalid event never blocks the others: its domain writes roll back and, while its device has rejection quota available, the rejected `FieldEvent` is stored with its `ReviewItem`. With no slot left, only that event returns `rejection_quota_exceeded` and remains on the phone (see Rejection quota). Its payload is stored as received, except (decision 74) when it is too large, too deep or not storable (lone surrogate, non-finite number): then a marker `{"_not_stored": "<code>", "size_bytes": n}` is stored instead, so a hostile phone cannot fill the table with junk; a NUL character is replaced by U+FFFD.
- **Precedence** when several statuses apply: `rejected` over `in_review` over `accepted`. Among in-review reasons: `final_upload_after_revoke`, then a handler's own, then the shift's (`captured_after_shift_close`), then `clock_skew`.
- **Clock skew** (decision 62). `skew = sent_at - server_received_at`. If `|skew|` is over `clock_skew_review_seconds` (the value in force when the server received the batch, `rules.selectors.get_values_in_force`), every event of the batch is `in_review` with `clock_skew`; so is an event with `device_time > sent_at + threshold`. Never rejected for skew alone, and an old event sent late is not flagged for being old. With no value configured **[PENDING client]** nothing is flagged, `clock_skew_seconds` is stored on every event and a warning is logged.
- **Doubtful events do not change records** (decision 73). When an event will land `in_review` anyway (`ctx.review_code` is set: final upload or clock skew), a `record.void` is validated but does **not** void its target: the void event is stored `in_review` and the target stays intact until a supervisor accepts it (#113 applies supported original effects once). All handler families use the same no-effect cutover; original plain observations survive separately from their rolled-back writes.
- **Final upload.** A revoked session may upload once when an administrator revoked it with `allow_final_upload` (#4). The events are stored `in_review` with `final_upload_after_revoke`, the answer carries `X-Session-Revoked: true`, the second attempt is `401 session_revoked`. The request holds the user and session locks for its whole duration, so the batch is bounded and nothing in the pipeline or a handler calls an external service.
- **Immutable.** `FieldEvent` and `ReviewItem` are insert-only (model, manager and a PostgreSQL trigger). Only the void fields of an event can change, once.
- **Isolation.** Every row carries `organization_id`. The organization comes from the token, never from the body. A void of another organization's event looks like a missing one.

## Limits and throttle

All are environment settings (technical limits, not business rules). Defaults are **[ASSUMPTION]** until the field test (#13), except the owner-delegated SA09 quota settings below.

| Setting | Default | Effect |
|---|---|---|
| `SYNC_MAX_BODY_BYTES` | `1048576` (1 MB) | `413` by `Content-Length` |
| `SYNC_MAX_EVENTS` | `200` | `413` when exceeded |
| `SYNC_MAX_EVENT_PAYLOAD_BYTES` | `16384` (16 KB) | Per event `event_payload_too_large` (canonical JSON size) |
| `THROTTLE_FIELD_SYNC_RATE` | `60/min` | `429` per device (not per IP or user) |
| `API_CURSOR_PAGE_SIZE` | `100` | Page of `changes.reviews` |
| `SYNC_CURSOR_MAX_AGE_SECONDS` | `2592000` (30 days) | A `changes.cursor` older than this is `invalid_cursor`: after a long inactivity the phone does a clean resync (recovery above) |
| `SYNC_LOCK_TIMEOUT_MS` | `3000` | Longest wait for any lock inside a batch transaction (`SET LOCAL lock_timeout`); then `429 sync_in_progress` |
| `SYNC_RETRY_AFTER_SECONDS` | `2` | `Retry-After` of `sync_in_progress` |
| `SYNC_MAX_REJECTIONS_PER_DEVICE_PER_DAY` | `1000` | New stored rejections per device and organization-local receipt day; env integer in `100..10000`, invalid values fail at settings load (SA09, decision 89) |
| `SYNC_REJECTION_ALERT_PERCENTS` | `80,100` | Comma-separated integer percentages in `1..100`; nonempty; invalid values fail at settings load; duplicates removed, sorted; each threshold is rounded up (SA09) |

## Rejection quota (#56, SA09)

`RejectionQuotaCounter` is mutable bookkeeping with `organization_id`, `device_id`, `local_date`
and `count`, unique on `(device, local_date)`. It does not change `FieldEvent` or `ReviewItem`:
those audit rows remain insert-only. The quota counts only **new stored rejected events**.
A revoked phone's **final upload** is never refused by the quota (it happens once and cannot be retried, so its rejections are stored without claiming a slot; it is bounded by `SYNC_MAX_EVENTS`).
Accepted and `in_review` events never claim a slot and are always processed, including when
other events of the same batch hit the quota. Existing review items, pulls and cursors are unchanged.

**Deliberate deviation from issue #56's proposed blanket `429`:** a valid batch still responds
`200` with a result for every event, in request order. Each rejection beyond the quota produces:

```json
{"id": "uuid", "status": "rejected", "code": "rejection_quota_exceeded", "params": {"retry_after_seconds": 43200}}
```

No `FieldEvent` and no `ReviewItem` are inserted for that result. When at least one result has
that code, the `200` response also has `Retry-After: N`, equal to its `retry_after_seconds`.
Without a blocked result the quota adds no header, even if the last available slot was used.

**Phone recovery:** unlike final rejection codes, `rejection_quota_exceeded` means **not stored**.
Never discard that event or its evidence. Keep the original id and payload in the outbox or
quarantine, resend after `Retry-After`, and continue sending valid events. It is a retry control
code, separate from the final, translated rejection verdicts in `REJECTED_CODES`. Mobile handling
and localized copy are outside this backend change. No rejection is fabricated in the review queue
for an event that was not stored; the phone remains the source of that evidence.

The counter day is the batch's `server_received_at` converted with `ZoneInfo(Organization.timezone)`;
never the phone's clock or the deployment's timezone. Every event of a batch uses that one day,
even if processing crosses midnight. The next receipt-local midnight selects a new row; old counters
are retained. The delay is the ceiling of actual seconds to that midnight (UTC instants, so DST
changes are handled), minimum 1. UTC midnight does not reset a Mexico City counter.

The Nth rejection is stored; the (N+1)th is not. A stored rejection replays its original result
without claiming a slot, including at full quota. A blocked event has no server row, so retrying it
on the next local day validates and stores it normally. Different devices have independent quotas;
two couriers sharing a device share its quota. Quotas start counting new rejections at deployment;
there is no audit-row backfill or deletion. Operators must use the same deployment limits on all workers.

### Atomic claims and lock order

The race rule is a unique device/day row plus a conditional database increment, never a Python
read-then-write check. Inside `EventProcessor._reject`'s own savepoint, `get_or_create` (unique index
arbitrates concurrent creation) is followed by `UPDATE ... SET count = count + 1 WHERE count < limit`.
The row stays locked until batch commit. The event and review item are inserted after the claim.
A duplicate event id rolls back that savepoint, including the claim and any scheduled alerts, then
replays the stored result. If a claim fails after waiting for the final slot, the processor rechecks
the stored id: a concurrent winner must resolve as a replay or `event_id_conflict`, rather than quota.

Order: any final-upload `User` / `DeviceSession` locks first; courier advisory try-lock; handler row
locks of the event; quota counter in the rejection savepoint. Nothing after the counter explicitly
locks a user, device, session or token row. Rejected handler writes/locks are rolled back before
rejection storage; locks from earlier successful events may remain until batch end. A later event
may run its own handler, so domain-row cycles remain subject to the existing bounded wait policy.
Each batch has exactly one authenticated device and one receipt-local day, hence at most one quota
row: two batches cannot acquire *different quota rows* in opposite order. Shared devices serialize
slot claims on that row even for different couriers. See [`accounts/README.md`](../backend/accounts/README.md#row-lock-order).

The counter's creation/update and deferred FK checks run under the existing `SET LOCAL lock_timeout`.
SQLSTATE `55P03` or `40P01` follows the existing `sync_batch` mapping to `429 sync_in_progress`;
it rolls back the **whole batch**, counter increments, events, review items, alerts and any final-upload
consumption. This 429 retains its short `SYNC_RETRY_AFTER_SECONDS` delay, distinct from the quota's
per-event `200` response and local-midnight delay.

### Operator alerts

Logger `field_sync.services` emits a warning only when a successful claim equals
`ceil(limit * percent / 100)` for a configured threshold. Default: once at 80% and once at 100%,
never for a replay or an unstored rejection. A duplicate percentage is normalized once at settings
load. Several distinct percentages may round to one count; each still emits its own crossing.
Structured fields and the log line carry only `organization`, `device`, `local_date`, `count`,
`limit`, `threshold_percent`, without personal data or payloads. `transaction.on_commit` discards
alerts from a rolled-back savepoint or batch; a successful retry alerts once. This is operator logging,
not notification delivery (#49), and does not aggregate or change review items (#22).

Implementation APIs: [Django atomic get-or-create/update](https://docs.djangoproject.com/en/5.2/ref/models/querysets/),
[on-commit and savepoints](https://docs.djangoproject.com/en/5.2/topics/db/transactions/#savepoints),
[drf-spectacular response headers](https://drf-spectacular.readthedocs.io/en/latest/drf_spectacular.html#drf_spectacular.utils.OpenApiParameter).

## The `changes.cursor`

A signed token (`django.core.signing`) bound to the organization and the user and valid for `SYNC_CURSOR_MAX_AGE_SECONDS`: a forged, edited, copied or expired cursor is `400 invalid_cursor` (recovery above). It holds the `courier_sequence` of the last item delivered: a counter per (organization, courier), assigned `max + 1` when the review item is created, never a timestamp. A clock that goes back, or two items created in the same instant, cannot make the phone skip an item. That is gap-free because the sequence is assigned, and the pull runs, under the courier's batch lock. The phone still deduplicates by `id` (a retry after `invalid_cursor` returns items again).

> **Rule for every writer of a courier's review items (#22 and any later epic):** take `field_sync.services.lock_courier_batches` for that (organization, courier) first and create the item only through `reviews.services.create_review_item`, which assigns `courier_sequence`. A writer outside the lock could commit a lower sequence behind a cursor already issued. The unique constraint `(organization, courier, courier_sequence)` only catches a writer that forgot the lock; it does not replace it.

## The handler registry (`field_sync/registry.py`)

Each epic owns its event types. It registers one handler per `(event_type, schema_version)` from its `AppConfig.ready()`:

```python
from field_sync.registry import EventHandler, register


def ready(self) -> None:
    register(EventHandler("ovitrap.check", 1, OvitrapCheckPayload, apply_ovitrap_check))
```

| Piece | Contract |
|---|---|
| `payload_serializer` | A DRF serializer for `payload`. It gets `context["request"].organization`, so `OrgScopedPrimaryKeyRelatedField` works. Failure is `invalid_payload`. |
| `apply(ctx, data)` | Writes the domain records. Return normally for `accepted`; raise `EventRejected(code, params)` to roll **every** write back and store the event `rejected`; raise `EventNeedsReview(code, params)` to roll back operational writes/callbacks and retain the immutable source `in_review`. |
| `ctx` | `organization`, `user`, `device`, `envelope` (the validated event), `server_received_at`, `review_code` (set when the event will be reviewed anyway; its operational writes will roll back) and `rules_at(at)` (lazy: the rule values in force at `at`, usually `device_time`). |
| `on_void(ctx, voided_event)` | Optional. Runs in the savepoint of a `record.void` that voids an event of this type; may raise `EventRejected` to refuse. |

Rules for handlers: keep row locks short: the batch runs under `SET LOCAL lock_timeout` (`SYNC_LOCK_TIMEOUT_MS`, 3 s), which also bounds the `select_for_update` waits of handlers, and a longer wait turns the **whole batch** into `429 sync_in_progress` (it rolls back and the phone retries); validate your own unique constraints and raise `EventRejected`, never let the database detect them (an `IntegrityError` from a handler is a `500` for the whole batch, because it cannot be told from a corrupted state); declare every code you raise in `EventHandler.codes`; write only through the current transaction and only domain tables (no code outside the savepoint, or a rejection would leave debris); no external calls (HTTP, storage, email: the view may hold locks); no user-facing text; never trust `organization_id` from the payload. Registering a pair twice raises `ImproperlyConfigured`. `tests/test_sync_registry.py` checks the contract of every registered handler (shape, and that each declared `codes` entry has its `sync.result.*` key in both locales and a row in this document), so a new epic gets that check for free.

### Event types and who registers them

| Event type | Registered by |
|---|---|
| `record.void` | #5 (this app) |
| `shift.open`, `shift.close` | #68 (`shifts` app) |
| `ovitrap.place`, `ovitrap.check`, `ovitrap.replace`, `ovitrap.relocate`, `ovitrap.remove` | #9 (`ovitrap.check` carries `paddle_present` and `has_eggs`, `null` without a paddle; feeds `/bags/receive/`, W34) |
| `fuel.load` | `fleet` app (#103) |
| `incident.report`, `emergency.accident` | `incidents` app (#104) |
| `incident.comment` | `incidents` app (#327); the courier's offline reply to an own incident |
| `release.record` | `releases` app (#116); authoritative permit/training/task/stock revalidation |
| `sample.collect` | Existing `lab.samples` module (#117); immutable source/method/origin collection proof |
| `track.segment` | `tracks` app (#370); courier track during an open shift, replaces the planned `location.ping` |
| `shift.observation_reply` | `shifts` app (#444); the courier's answer to a W29 observation of their closed shift |

Count and other families without a real
registered handler remain unavailable. Their presence in the backlog or a
generic schema is not an operational capability.

### Append-only reviews (#113)

A NEW `in_review` source has no operational effects. The pipeline retains its
preparation locks, rolls back a separate inner operational savepoint (including
its operational callbacks), then stores the immutable FieldEvent, ReviewItem,
source observations, causal identity and original evidence links. Critical-review
audit publication is recoverable after commit; outboxed never means delivered.

`causal_parent_pending` retains an owned typed parent dependency without dispatching
work or inventing a parent row/FK. A missing declared void target is preserved in
the original envelope independently of its nullable relational FK. Later valid
resolution appends a fact and never fills that old FK or retargets the source.
Exact source replay still returns its original result. Accepting a parent does
not automatically replay its children.

`motorcycle_safety_hold` retains a capture for review while an actual or derived
motorcycle safety hold blocks work. A pending severe review is not a fabricated
MotorcycleBlockEvent. Accepting a severe source can create its real fault once;
it cannot authorize departure or clear that fault. Closure-only work on an owned
legacy frame preserves safety holds and does not accept its opening.

Supervisor decisions append separately from ingest status. A valid acceptance
applies the original registered operation once or adopts a complete proven legacy
materialization; it writes a unique effect receipt in the same transaction.
Unknown history, unavailable handlers, changed fuel comparison context and
mandatory safety/evidence gaps remain explicit blockers. A new audit photo cannot
replace the original declared mandatory upload UUID. Source timestamps, payload
hash, rule/catalog references and original ReviewItem sequence never change.

The single typed `history` producer publishes actual review/whole-shift decisions
through CourierChange and a publication receipt. Current real source/whole-shift
subjects are authorized before LIMIT, cursor and bootstrap, including every
applicable center/quadrant pair. Captured subject vectors remain audit data and
never become durable permission. Unknown-context audit is nonterminal/pending
and is not broadcast without a safely proven subject vector.

### Shifts (#68)

**Motorcycle authorization (#201).** `shift.open` requires the current paired
`field_event.sync` grant for the motorcycle's center; `motorcycle.read` and
`motorcycle.manage` are not required and never widen that grant. An unassigned
motorcycle (`center = null`) requires an explicit all-center sync grant. Quadrant
scope is inapplicable and cannot substitute for center scope. Unknown, foreign,
voided and out-of-scope motorcycles all return `motorcycle_unknown` with empty
params before blocked/in-use state is examined. A non-locking lookup and current
scope check reject an unavailable motorcycle before waiting for its row lock, so
contention on an out-of-scope motorcycle cannot turn that answer into a revealing
`429 sync_in_progress`. An authorized candidate is then row-locked and its current
center and grants are rechecked. Each scope check captures active membership and
profiles in one SQL statement through the shared selectors, without a configuration
row lock. The locked recheck is the final authorization snapshot, including on a
final upload; a downloaded bundle or the event's capture time never supplies
authority. Scope changes committed before that snapshot apply to pending events.

A shift is the courier's day. The phone generates the shift UUID and sends it as the envelope `shift_id` of `shift.open`; every later event of that day carries the same `shift_id`. `GET /shifts/` and `GET /shifts/{id}/` (permission `shift.read`: supervisor, admin) read the result; see `api-conventions.md`.

**`shift.open`** (schema 1): `shift_id` required; payload `{motorcycle_code: str, odometer_km: int, checks: [{item: str, result: "ok"|"minor"|"severe", note?: str}], note?: str, evidence_ids?: [uuid]}`. `evidence_ids` (at most 10) declares the odometer photos already enrolled as uploads: after the verdict, `uploads.linking` links each upload of the same user, device and organization to the event, with the motorcycle named by `motorcycle_code` as the scope (`FIELD_UPLOAD` + `FIELD_EVENT_SYNC`), exactly as `fuel.load` does. A foreign, unknown, PDF or out-of-scope id stays declared and unlinked; it never rejects the opening. `item` is the `code` of an active item of the closed catalog `motorcycle-check-item`, at most once each; the list may be empty (the checklist is configured per organization, so the server does not require every item). Rejections in this order: `invalid_payload` (shape, unknown or repeated checklist item, missing or reused `shift_id`), `motorcycle_unknown`, `odometer_out_of_range`, `shift_already_open`, `motorcycle_blocked`, `motorcycle_in_use`, `center_inactive`. The field codes inside `invalid_payload` `params.fields` are: `checks: ["unknown_item"]` (an item that is not an active item of `motorcycle-check-item`), `checks: ["duplicate_item"]` (the same item twice), `shift_id: ["required"]` (missing) and `shift_id: ["already_used"]` (the id belongs to a shift already, also one inserted by a concurrent batch of another courier, also of another organization: one answer for all). When a `severe` line and a decreased odometer coincide, `severe_check` wins and the decrease is not reported separately. A `severe` line retains the source `in_review` (`severe_check`) without creating a Shift/check/block; it derives a pending safety hold until a valid acceptance or explicit safety disposition. An open below the highest odometer (open or close reading of any shift) ever recorded for the motorcycle in the organization retains the source `in_review` (`odometer_decreased`) without opening a Shift. The reference is the maximum because an odometer only goes up: it needs no ordering of shifts (events of one batch share their receipt time and the phone's clock cannot be trusted).

**`shift.close`** (schema 1): `shift_id` required; payload `{odometer_km: int, note?: str}`. `shift_not_open` when the shift does not exist, is another courier's or another organization's (the same answer) or is already closed. An odometer below the open reading retains the source `in_review` (`odometer_decreased`) without closing the Shift; the immutable captured values are not lost. The threshold is "any decrease" [ASSUMPTION; a rule parameter if the client wants a tolerance].

#### Lost-shift recovery (#383)

Bootstrap and every normal changes page expose optional nullable root `open_shift`:
`{shift_id: UUID, code: str, motorcycle_code: str, opened_at_device: datetime,
current_start_km: int} | null`. It is the requesting courier's own OPEN Shift in
the authenticated organization, observed under the request's existing courier
lock. Null means no open shift; legacy omission is unavailable. No other courier's
or organization's shift is exposed. Final/revoked no-pull pages return null.

`ShiftsConfig.ready()` registers the reader through a field-sync hook, following
the `sample_capture` ownership pattern; `field_sync` does not import `shifts`.
This is root metadata, not a BundleProducer or CourierChange kind. The root
`BOOTSTRAP_SCHEMA_VERSION` stays 2 and producer versions stay unchanged: the
optional additive field preserves existing decoders and cursor contracts, as
with `sample_capture` (#139). Its actual content participates in `bundle_version`
and the ETag, so opening or closing a shift changes both.

The phone persists the snapshot in KV in its existing projection transaction;
there is no SQLite migration. Before opening, a snapshot that does not match the
phone's own local opening requires recovery unless a local close of that shift
is pending. The notice identifies the shift code, motorcycle and opening date.
The courier supplies the required close odometer and an optional note, then the
phone queues an ordinary `shift.close` with the server `shift_id` and a
`device_time` strictly before the new `shift.open`. Existing validation and review
rules still apply. A `shift_already_open` rejection requests a full bootstrap and
returns to the same recovery instead of repeating the correction loop. Rejected
events show rejection copy rather than promising automatic delivery.

Closing is authorized by organization and courier, not opening-device identity:
another device of the same courier can close the shift. The original opening
device stays on `Shift.device`; the closing device is retained on
`Shift.closed_event.device`. No new event, permission, office close or automatic
close is introduced. #389 motorcycle changes remain outside this contract.

**Events that name a shift.** Every other event with a `shift_id` (except `record.void`, which may correct an event of any day) is checked first: a shift that does not exist, is another courier's or another organization's is `rejected` `shift_not_open`; a closed shift accepts events whose `device_time` is not after `closed_at_device` (offline work often reaches the server after the close) and stores later ones `in_review` `captured_after_shift_close` (no operational effects, `ctx.review_code` set). `shift_not_open` is only ever a rejection. The check is a registered envelope check (`field_sync.registry.register_envelope_check`, registered by `shifts` in `AppConfig.ready()`); with none registered the pipeline validates nothing. Handlers that must not run outside a shift (`track.segment`, #370) also require `shift_id`, which the pipeline cannot know. The only handlers that opt out of this check (`checks_shift=False`) are `shift.open`, `shift.close`, `shift.motorcycle_change`, `shift.observation_reply`, `record.void`, `transfer.dispatch`, `transfer.receive`, `track.segment`, `privacy.notice_acknowledge` (#120) and `incident.comment` (#327: a reply to an own incident is not shift work and may arrive after the shift closed); `tests/test_shift_guard.py` pins the list.

**Ordering.** Inside one batch events are processed by `(device_time, id)`, so an open and its close work in any array order. Across batches the phone sends its outbox in order. A close/child with a proven owned pending typed parent is retained `in_review` with `causal_parent_pending`; unknown/foreign/ambiguous parents keep the existing safe denial. No parent row/FK or automatic child replay is invented. Two events with the same `device_time` are ordered by id, which is arbitrary: the app must not stamp an open and its close with the same instant.

**One open shift per courier and per motorcycle** are enforced by partial unique indexes (`shift_one_open_per_courier`, `shift_one_open_per_motorcycle`); the handler checks first (the motorcycle row is locked, so two couriers cannot both pass) and a reused shift id that loses a race on the primary key is caught in its own savepoint and answered `invalid_payload`, so none of them is an `IntegrityError` for the batch. Batches of one courier are already serialized (try lock), so two phones of the same courier opening together give one `accepted` and one `429 sync_in_progress` (or, when they run one after the other, `shift_already_open`). `Shift` and `MotorcycleCheck` also have database triggers: no deletes, a checklist line is never updated, a shift is only updated by closing it while open. A shift event cannot be voided by its author (`shift_event_not_voidable`): corrections are a supervisor's (#34).

### Courier track (#370)

**`shift.observation_reply`** (schema 1, #444): `shift_id` required (the observed shift; missing: `invalid_payload`). Payload `{decision_id: uuid, note?: string, evidence_ids?: [uuid]}`: at least one of a non-blank `note` (trimmed, up to the shift note limit) or up to 10 `evidence_ids` (`reply_empty` in `params.fields.note`, `invalid_payload`). Accepted only for the sender's own shift and only while `decision_id` is an `observe` and the shift's latest decision (`shift_not_observed`, `observation_superseded`); it writes one insert-only `ShiftObservationReply` under the same row lock `decide_shift` takes, notifies the observing supervisor (`shift.reply_received`) and never changes the Shift. Like `track.segment` it opts out of the envelope shift check (the shift is closed when the courier answers), is an observation and not a work source (whole-shift validation ignores it: scope vector, blockers and fingerprint), resolves its subject through the shift's last motorcycle center, has no review adapter and cannot be voided by its author (`shift_event_not_voidable`). Declared `evidence_ids` follow the `shift.open` rule (linked when the upload is ready; readable by `shift.read` over the shift). Idempotent by event id; several replies to one observation are allowed. W29 shows the replies under the observation; the validation projection reports `courier_state`: `awaiting_courier` until a reply exists, then `reply_received`, null when the latest decision is an approval.

**`track.segment`** (schema 1): `shift_id` required (missing: `invalid_payload` with `params.fields.shift_id: ["required"]`); `device_time` is the time of the last position. Payload `{started_at: ISO-8601 device time, positions: [[offset_s, lat, lng, accuracy_m], ...]}`: 1..250 positions (`min_length` / `max_length`); `offset_s` an integer 0..86 400 seconds from `started_at`, non-decreasing (`not_ordered`); `lat` in [-90, 90] and `lng` in [-180, 180] degrees with at most 6 decimals; `accuracy_m` an integer 0..5000; booleans, strings, non-finite numbers and out-of-range integers of any size are refused (`invalid_position`); `started_at` outside 2020..2100 is `out_of_range` in `params.fields.started_at`. Every failure is `rejected` `invalid_payload` with the code in `params.fields.<field>`. At 250 positions a payload is about 10 KB, under `SYNC_MAX_EVENT_PAYLOAD_BYTES`.

The handler opts out of the envelope shift check (`checks_shift=False`) and checks the shift itself: one that does not exist, is another courier's or another organization's is `rejected` `shift_not_open` (`{shift_id}`), the same answer for all three. When no Shift exists because the sender's own `shift.open` of that id is stored `in_review` (severe check, decreased odometer, clock skew), the segment is retained `in_review` with `causal_parent_pending` (`{shift_id}`) instead, so the track of a reviewed shift is not lost. A track is an observation, not an operational effect, so a motorcycle safety hold does not retain it. Positions before `opened_at_device`, after `closed_at_device` or later than the server receipt plus `clock_skew_review_seconds` (300 s when not configured: a forward clock cannot pin the last position) are dropped (counted in `TrackSegment.trimmed_count`), never reviewed; a segment with no position left is `accepted` with no row. Otherwise one insert-only `TrackSegment` is written in the event savepoint with the kept positions rebased to the first kept one. A segment that lands `in_review` for the batch (clock skew, final upload) writes nothing and is counted in `pending_review_count` of `GET /shifts/{id}/track/` until it is voided or gets a terminal review decision. `track.segment` has no review adapter: a supervisor can only reject or void a reviewed segment; accepting it answers `handler_unavailable`, so a reviewed segment is never drawn. Idempotent by event id like every event. The courier cannot void a segment: `record.void` of a `track.segment` is `rejected` `track_segment_not_voidable` (owner decision, decision 174). A source voided by any other path is excluded from every read. Track segments are not work sources of the shift: whole-shift validation (#34) ignores them (scope vector, blockers, fingerprint), so a late or reviewed segment never blocks or invalidates a shift decision; review items of `track.segment` resolve their subject through the shift's motorcycle center, like `shift.close`. Reads: `GET /shifts/positions/` and `GET /shifts/{id}/track/` (`api-conventions.md`). The phone's capture parameters are the `track_*` rule parameters (`backend/rules/README.md`); the server does not read them.

### `shift.motorcycle_change` (#389 part 2)

Schema 1 uses the envelope's existing `shift_id` and client event UUID:

```json
{"from_motorcycle_code":"M-03","from_odometer_km":12020,"reason_code":"flat_tire","note":"Rear tire punctured","to_motorcycle_code":"M-04","to_odometer_km":5000,"to_checks":[{"item":"tires","result":"ok"}]}
```

`to_checks` has the same contract as `shift.open.checks`; `note` is optional except
for the `other` reason. Reasons come from the organization catalog
`motorcycle-change-reason` (seed: `breakdown`, `flat_tire`, `other`). Unknown or
inactive reasons are `invalid_payload`. No existing `photo_refs` contract is
available for this event; report evidence through the existing incident contract.
The event is not voidable (`shift_event_not_voidable`) and has `checks_shift=False`.

Missing/foreign/closed shifts use `shift_not_open`; missing envelope `shift_id`
is `invalid_payload`. Unknown, voided or out-of-scope motorcycles use
`motorcycle_unknown`; replacement availability uses `motorcycle_blocked`,
`motorcycle_in_use` and `center_inactive`. Both odometers use
`odometer_out_of_range`. Identical codes use `invalid_payload` with
`fields.to_motorcycle_code: ["same_motorcycle"]`; a stale source uses
`fields.from_motorcycle_code: ["invalid"]`. **[ASSUMPTION]** A device time before
the current use's start is `invalid_payload` (`fields.device_time: ["invalid"]`),
so acknowledged clock skew cannot create reversed history. Standard double-time
threshold handling still retains clock-skew captures `in_review`. Neither change
nor close, including explicit review acceptance, may end a use before its device
start or below its starting odometer; these invariants cannot be waived in review.

One savepoint ends the current use, starts the replacement, inserts attributed
checks and updates `Shift.motorcycle`; first-use identity and opening odometer
remain retained. `severe_check` or `odometer_decreased` retain the immutable source
`in_review` without these effects, as for opening. A pending severe checklist
holds the target motorcycle. Source review includes both motorcycle allocations;
acceptance applies the exact original event once. The courier try-lock precedes
all involved motorcycles in PK order, then Shift; conflicts retry with 429.
Historical motorcycles remain locked in PK order, while change scope covers only
source/target and close scope covers only the current use.

Only an undecided `shift.motorcycle_change` holds causal children. The latest
strictly earlier undecided change of the same shift is the causal parent of every
later `checks_shift=True` event and of close/change. Those captures retain
`in_review` with `causal_parent_pending` and no operational effects. Accept, void
or reject releases the dependency for explicit evaluation of each child against
the actual server use at its own `device_time`; no terminal parent decision
automatically replays or authorizes a child. After the parent applies, sibling
children resolve independently against the actual use/motorcycle; mutable context
observed while held is not authority. Fuel naming A after a
pending A -> B change has fuel comparison `available: False`; A's baseline cannot stand
in for B. This chain also preserves pending openings.
An explicitly reviewed held fuel load remains decidable after close when its
capture belongs to the actual ended use; accepting another sibling does not
invalidate that use or motorcycle identity.

For `breakdown`, the phone submits the existing `incident.report` alongside the
change, explicitly referencing the old motorcycle and the same shift. It supplies
the real configured incident type version; that configuration alone controls
dispatch blocking. Decision 185 preserves existing batch ordering and per-event savepoints:
both accepted events commit together, while a rejected/reviewed
event retains its individual result. Callers must inspect both results.
The current-use `open_shift` snapshot already exposes the replacement in bootstrap
and every changes page; no bundle shape or producer version changes.

### `record.void`

Schema version stays **1**: **[ASSUMPTION]** no production phone uses the old reason-only payload yet. The payload is now `{reason_code: str, reason?: str}`; a missing/blank code is `invalid_payload` (`params.fields.reason_code: ["required"]`). The shared resolver looks up the code only in the target's organization and catalog. Unknown/foreign codes (or a missing catalog) are `rejected` with `void_reason_code_unknown`. `other` requires text: missing/blank is `invalid_payload` with `params.fields.reason: ["void_reason_required_for_other"]`; present text goes through all #32 validation, including the visible-character minimum. A regular choice accepts no note or a short note; notes still undergo normalization, character and maximum-length checks. Text failures use `invalid_payload` with the same `fields` and `field_params` mapping as #32. Validation of unknown codes and text precedes the inactive-choice decision. A known but inactive code becomes `in_review` with `void_reason_code_deactivated`; neither it nor a void already going to review changes the target. On supported supervisor acceptance (#113), revalidate the choice and run the target's `on_void` hook. Both `void_reason_code` and normalized `void_reason` are stored on an applied void; historical voids keep their text with code `other`.

`{type: "record.void", payload: {reason_code, reason?}, voids_event_id}`. The author of an event voids it (not when the void itself goes to review: see "Doubtful events" above). **#113 accepting a void in review:** applying it must run the target type's `on_void` hook, exactly as an ordinary void does, and may be refused by it; and when two voids in review point at the same target, accepting the first one voids it and the second resolves as `already_voided`. Both can exist because a void in review leaves the target untouched: the target keeps its row and gets its void fields; the void event references it. Another user's event is `void_target_not_owned`; one of another organization or a missing one `void_target_not_found`; a second void `already_voided`. [ASSUMPTION] Rejected events and void events are not valid targets (`void_target_not_found`). #113 supervisor decisions append separately from the original capture.

## Review items

`GET /api/v1/review-items/` requires current `review_item.read`, uses standard page-number paging, kind/code filters, search and explicit ordering. Detail exposes original source/provenance separately from current state/evaluation and ordered decision timeline. POST `{id}/accept/`, `void/`, `open-incident/` requires `review_item.decide`, expected_revision/reason and optional evidence_ids; void may additionally supply the narrowly bounded safety_disposition. #113 appends immutable decisions and actual receipts without rewriting the original ReviewItem or ingest result.

## Private evidence uploads (#102)

`POST /api/v1/field/uploads/` accepts `{content_type,size_bytes,sha256}` and optional
`client_id`/typed `context`, returning `{upload_id,url,method:"PUT",headers,expires_at}`.
This delivery uses authenticated private LOCAL PUT leases for 15 minutes, not S3.
JPEG/PNG only, <=10 MiB and 25 MP; finalization verifies actual size/type/original
hash, strips metadata with Pillow and records a separate sanitized-object hash.
Renew retains the public ID/phone file. Bytes/sanitization never run under sync locks.

An offline evidence UUID remains immutable: supply it as client_id when authorizing.
Three-field authorization stays private/unbound and grants no parent access.
After verification, an incoming event may consume its own unbound evidence under
the Upload lock; post-_store creates its exact source binding in the SAME event
transaction. Fault clearance instead requires an existing exact-fault binding.
Post-_store linkage survives in_review independently of operational
effects; late metadata can bind the same retained UUID. Finalized-first evidence is
locked before required effects and bound after source insertion. Late finalize never
accepts review or rewrites ingest payload/status/clocks/provenance (#113).

Actual gates: lifecycle replace/relocate/remove; check when the exact archived
finding/paddle requires_photo flag is true; fleet clear_fault for its exact fault.
Check adds optional evidence_ids default []. Pending files use existing
ovitrap_evidence_required (already translated); no new sync code. Optional placement
and fuel references do not gain a new gate or automatic status change. Downloads
recheck CURRENT parent read/history access and return sanitized private no-store
bytes; void alone does not hide authorized history. Upload byte endpoints reject
the special revoked final-upload entitlement: retain local files and reauthorize
under a valid session. Existing bounded JSON final-sync ordering is unchanged.
Mobile transport/check serialization is #246; no native upload claim. Full contract,
HTTP codes and lock matrix: api-conventions.md and ../backend/uploads/README.md.

## Pending

- **[PENDING client]** `clock_skew_review_seconds` value (a safety parameter, no seeded value).
- Notifications of rejected or critical events: #49 (the review items already cover the supervisor's list).
- `location.ping` frequency and retention: #8.


## Fleet fuel loads (#103 / B-05)

`fuel.load` schema 1 payload:

```json
{"motorcycle_id":"M-03","litres":"1.000","amount":"25.00","currency":"MXN","odometer_km":12000,"receipt_upload_id":null,"is_full_refill":true}
```

Despite the field name, motorcycle_id identifies the immutable motorcycle **code**,
like shift.open schema 1. Requires the pipeline's field_event.sync permission and
the courier's open shift on the matching motorcycle, without motorcycle.manage.
An out-of-scope motorcycle returns motorcycle_unknown without disclosing existence.
Unknown and foreign codes share a refusal and write no fuel. When the matching
shift/use preflight fails first, its existing fuel_motorcycle_mismatch takes
precedence over the handler's motorcycle_unknown.
Existing shift_not_open, odometer_decreased and invalid_payload codes also apply.
Fuel capture rechecks the same current paired `field_event.sync` center scope as
`shift.open`, `shift.close` and `shift.motorcycle_change`, before and under the
motorcycle lock. Unassigned motorcycles require an explicit all-centers grant.
Review acceptance uses retained historical scope. The matching courier shift/use
at `device_time` remains required; having opened it does not preserve a removed
center grant for a later ordinary capture.

| Code | Status | Meaning |
| --- | --- | --- |
| `motorcycle_unknown` | rejected | No visible current motorcycle at the scope check; no fuel row is written. Matching shift/use refusal can take precedence. |
| `fuel_motorcycle_mismatch` | rejected | Payload motorcycle is not the courier's open-shift motorcycle. |
| `fuel_currency_mismatch` | rejected | Payload `currency` is not the organization currency in effect at `device_time` (#462 S4). A draft begun before a currency change keeps its old currency and is accepted; one stamped after the change must carry the new one. `params.currency` is the expected code. Checked before the motorcycle. |
| `fuel_efficiency_review` | in_review | Comparable efficiency outside event-time configured inclusive bounds. Params preserve threshold_min/max, rule_provenance (version ids/effective dates), baseline_id and efficiency_km_l. |
| `fuel_event_not_voidable` | rejected | Fuel correction must preserve dependent intervals; supervisor decision workflow is #22. |

Positive finite fuel values and odometer 0..999999 are required; null receipt stays
receipt_pending. Only adjacent accepted full refills form a baseline; partial,
unknown, late or equal-time intervals are unavailable. Efficiency = delta km /
current litres; seeded 15/60 are inclusive, 14.99/60.01 request review, never
blocking capture or close. Decreases retain the values in review.

The pipeline's idempotency plus FuelLoad.event uniqueness apply once. Any new
in_review fuel (including clock/final-upload review) creates no FuelLoad. Original
calculation facts survive rollback; #113 applies/adopts supported effects once via
receipt. Effective legacy rows retain their provisional flags; no original event
status/timestamps/snapshot provenance is rewritten. Opaque UUID
receipt ids remain [ASSUMPTION] until uploads exist. Lock order stays unchanged;
Motorcycle try-lock contention is retryable 429 sync_in_progress, with Retry-After.
## Ovitrap placement/check (#111, B-14)

Schema 1 handlers are registered by ovitraps following the registry template.
`ovitrap.place`: `{sampling_point_id: UUID, ovitrap_id: UUID, supply_refs: UUID[],
evidence_ids: UUID[]}` (max 100 each, opaque/unverified; no inventory consumption).
`ovitrap.check`: `{ovitrap_id: UUID, finding: catalog code, paddle_present: bool,
has_eggs: bool|null, temperature_c: number|null, humidity_pct: number|null,
paddle_type: catalog code|null, is_lagged: bool, bag_code: human code|null,
bag_label_id?: UUID|null (scanned bag label; needs bag_code),
other_text?: string}`. Both place and check also accept the optional
`early_reason_code?: early-capture-reason code|null` and `early_reason_note?: string`
(#391, still schema 1: old phones omit them). Every other unknown key, including any
numeric egg-count key, is invalid_payload (`bag_label_id` is the optional exception). No paddle means null eggs/type/bag; present means boolean
eggs, type and bag. Closed-house/absent/missing/destroyed findings skip eggs.
Other requires text, regular choices forbid it. Negative paddles still have bags
and remain lab-countable. Lagged readings remain countable with exclusion provenance.

Ownership is effective sync scope over center AND quadrant. Rules/PointVersion
resolve at device_time, with applied rule version ids retained. Missing/null/zero
GPS accuracy or accuracy above max_gps_accuracy_m reviews. The envelope accepts
omitted/null accuracy_m so evidence reaches the handler. Historical distance is
max_distance_to_point_m (default 50 m, bounds 10..200). Speed compares with the
previous accepted ovitrap capture, using historical speed_lock_kmh.
All review outcomes create only FieldEvent/ReviewItem, no operational effects,
including final upload, clock and shift review. #113 acceptance uses original
observations, actual historical authority and current mandatory guards.

catalog_version resolves the exact archived delivered catalog. Missing archive
reviews; unknown item within it rejects; a retained now-inactive choice reviews.
Historical labels/flags remain in the archive. Pre-archive downloads cannot be
reconstructed and review. Repeat active ovitrap/week requires void first, and
bag codes remain reserved after void. record.void rechecks scope and appends
OvitrapVoid with normalized 10..1000 text. A bag shares its reading lifecycle;
existing readings block placement void. No nonexistent lab/incident dependencies
are invented. Sync conflicts remain per-event results under HTTP 200, with safe
params.blocked_by when applicable. Read-only HTTP resources add no correction route.
Original ingest status remains. QR parsing requires ASCII wbf:1:<kind>:<UUID>;
manual_capture is the explicit fallback. Kinds: lot, ovitrap, bag, release-device,
sample. Full decisions and assumptions: backend/ovitraps/README.md and ADR 99.

Early capture (#391, ADR 200): the server, never the phone, decides it. Take the
capture's organization-local date `d` and its organization epi week. When that week
has a task for the point and the action (`place`/`check`) and every such task is due
after `d`, the capture lands in_review `capture_before_due` with
`params {due_date: earliest such due date, reason_code: code|null}`, after every
other gate and before any write. A task due on or before `d` makes it on time; no task
that week means no review. A later B33/replanned task counts like any other. A reason
resolves in the delivered catalog snapshot like a finding (unknown rejects, inactive
reviews); `other` requires `early_reason_note`, a regular choice or no code forbids it.
Acceptance applies the capture once; ADR 180 still decides task completion, so an
accepted early capture never completes the task. Replay returns the stored result.

| Result code | Outcome |
| --- | --- |
| `ovitrap_point_inaccessible` | rejected, no operational effects |
| `ovitrap_inaccessible` | rejected, no operational effects |
| `ovitrap_identity_used` | rejected, no operational effects |
| `ovitrap_point_occupied` | rejected, no operational effects |
| `ovitrap_reading_exists` | rejected, no operational effects |
| `ovitrap_bag_code_used` | in_review, no operational effects: a free bag code already carried by another bag (typo or duplicate across phones); the paddle record is retained for the supervisor |
| `ovitrap_bag_label_unknown` | rejected, no operational effects: `bag_label_id` is not a label of the organization (never minted, or another organization's) |
| `ovitrap_bag_label_mismatch` | rejected, no operational effects: `bag_label_id` and `bag_code` belong to different labels |
| `ovitrap_bag_label_used` | in_review, no operational effects: the label already has a bag (two phones offline, or a reused sticker); not phone-acknowledgeable, a supervisor reconciles it like `ovitrap_stale_identity` |
| `ovitrap_catalog_item_unknown` | rejected, no operational effects |
| `ovitrap_catalog_item_deactivated` | in_review, no operational effects |
| `ovitrap_catalog_version_unavailable` | in_review, no operational effects |
| `ovitrap_gps_unusable` | in_review, no operational effects |
| `ovitrap_rules_unavailable` | in_review, no operational effects |
| `ovitrap_point_version_unavailable` | in_review, no operational effects |
| `ovitrap_too_far` | in_review, no operational effects |
| `ovitrap_speed_anomaly` | in_review, no operational effects |
| `late_work_after_quadrant_close` | in_review, no effects before original historical authority/inputs are proved and accepted once by the existing review owner. |
| `captured_after_quadrant_close` | in_review, no effects; supervisor decisions cannot grant retroactive work authority in the closed captured epoch. |
| `ovitrap_void_blocked` | rejected, no operational effects |
| `capture_before_due` | in_review, no operational effects: captured before its week's task was due; `params {due_date, reason_code}` (`reason_code` null = no reason) |

Every code maps to sync.result.<camelCase> in es-MX/en. Lock contention retains
retryable 429 sync_in_progress with Retry-After.


Ovitrap UUID isolation (#111 adversarial correction): ovitrap_id in place/check is
the phone-generated physical UUID, unique only inside the membership organization.
The database uses a separate internal PK. Place prechecks and concurrent unique
collisions apply only to (organization, client_uuid); a foreign existing UUID and
an unused one follow the same validation/gates (including identical code/params
for missing GPS). Check/void use the same scoped client UUID resolution. Own-org
reuse still returns ovitrap_identity_used; no new sync code is added.


## Scheduling integration boundary (#109, B-12)

SchedulingConfig.ready registers the assignments v7 producer (#116; v3 introduced by #212, v5 by #374, v7 by #441 and #443). Bootstrap returns
one flat list of kind=quadrant_assignment and kind=task rows, filtered by active
courier membership, organization and captured permission/paired center/quadrant
scope. IDs are stable quadrant/task UUIDs. Common fields are id, kind, quadrant_id,
courier, revision; tasks add code, point, action, date, category, source, protocol
target and is_completed. A release task (#441) has `point: null` and carries `release_point_id`, `release_point_code` and `location` ([lng, lat], the version pinned at planning); legacy release tasks on sampling points are never published. Quadrant-assignment rows never carry task fields. Include every owned task due on/after the current organization epi-week
start, with no upper bound, so the bootstrap cursor cannot skip future upserts.
Risk provenance resolves at each task's own week. No egg counts are published.
Producer v6 (#443) admits `action=remove`, a quadrant-close removal task planned by
`POST /quadrants/{id}/closure/plan-removals/` (one per active ovitrap, owned by the chosen
courier). An effective `ovitrap.remove` at the task's point applied after the task was planned
completes it (`is_completed=true`, published to the owner in the effect's transaction); a void or an
`in_review` source leaves it open. Unlike place/check it is not epi-week bucketed. Phones that
downloaded v5 get `invalid_cursor` and bootstrap again.
Organization/center metadata is checked before serialization and is not exposed.

change_assignment emits allocation remove/upsert (existing tasks retain ownership);
generate_schedule emits new owned tasks; reassign_pending removes from the old
owner and upserts for the new one; apply_import refreshes affected owned tasks in
its week when category/source/protocol changes. Each writer holds the planning
NOWAIT lock then every affected courier try-lock in sorted user UUID order before
point/domain locks and writes, through domain write + CourierChange append + commit.
Resource types are quadrant_assignment/task, scope is {center_id,quadrant_id}, and
resource_version hashes the payload, including risk provenance. Retryable scheduling
contention is 429 scheduling_in_progress, Retry-After: 1; replays append no extra rows.
No field events/result codes, capture timestamps or review acceptance (#22) change.
Accepted ovitrap.place/check and their accepted voids append task upserts in the
same savepoint as their effects. Completion retains GET /schedule/ semantics:
an active operational placement/reading at the same sampling point, action and
organization-local due date completes a task, regardless of the capturing courier.
Current explicit task ownership determines the recipient; quadrant allocation and
the capture's author do not transfer it. Only that owner, if active and included
in the fan-out's captured paired field.bootstrap scope, receives the task payload.
No unrelated authorized courier receives another courier's task.

Publication rule: acquire the shared organization lock and every existing fan-out
recipient try-lock before effects; append under those locks through commit. The
accepted capture's operational row exists before its FieldEvent is inserted, so
its pending effect explicitly completes matching tasks. A void uses the ORIGINAL
capture's local date and recomputes completion after the source void marker; it
reopens a task only when no matching active effect remains. Doubtful in_review
captures/voids and voided reviews without operational effects publish nothing.
Replayed UUIDs append nothing, and failures roll back source markers, effects and
both ovitrap/task feeds together. The existing User -> Device -> DeviceSession ->
TokenPair order and generic void-target lock are preserved; no network occurs
under these locks. Contention remains retryable 429 sync_in_progress.

The task's content-hash resource_version includes is_completed; ownership revisions
and original FieldEvent status/evidence stay unchanged. Producer v3 introduced that
completion schema boundary; v4 adds explicit release tasks (#116). Producer changes
update bundle schema_version and scope_revision, invalidating prior cursors before ingest.
Clients must bootstrap and atomically replace their old projections; immutable
historical v2 feed payloads are retained, never backfilled. Duplicate physical-
ovitrap/local-week readings remain rejected and completed tasks cannot be reassigned.
See [ADR 117 lead decisions](../backend/scheduling/README.md).

## Bootstrap and projection recovery (B-13, #110)

`GET /api/v1/field/bootstrap/` requires a live pinned device bearer token and
`field.bootstrap`. Session cookies cannot authorize it. The organization comes
from the authenticated membership/token, never URL/body. The once-only default
permission seed adds the grant to existing seeded courier/admin profiles:
`manage.py seed_organization_defaults --apply`; subsequent reruns preserve an
administrator's later revocation. Admin includes it for explicit delegation.

Response fields are `bundle_version`, `schema_version`, `generated_at`,
`scope_revision`, `cursor`, `catalog_version`, `rules_version`, `next_change_at`,
`map_manifest_ready`, `capture_context` (#289), optional nullable `sample_capture`
(#139) and `open_shift` (#383), followed by these fixed sections in order: `assignments`,
`supplies`, `permits`, `eligibility`, `history`, `map_manifests`, `quadrants`,
`sampling_points`, `ovitraps`. Every section is
present as a list, even when its dependency has no producer. Catalog/rules versions,
due time, schema and map readiness are deliberate additions to the issue contract.
`schema_version` is an opaque SHA-256 of the bundle contract version and registered
producer key/schema versions: even an empty producer's schema change creates a
new boundary. `bundle_version` is the canonical content SHA-256 excluding itself,
`cursor` and `generated_at`; timestamps/signature renewals alone do not change it.

The response uses `ETag: "<bundle_version>"`, `Cache-Control: private, no-cache`
and `Vary: X-Organization`. `If-None-Match` yields 304 only after authentication
and permission checks. Fetch at login, schema/bundle version changes and when
`next_change_at` is due. Rules/catalogs use their existing snapshots; due rule
transitions also change sync `changes.rules_version` and `changes.next_change_at`.
Business evaluations use capture-time `get_values_in_force(device_time)` and keep
their old values; receipt-time skew is the existing explicit exception (OP04).

A phone MUST stage and atomically replace only server projections, deduplicating
stable resource ids/versions. Drafts, recoverable unsent evidence and outbox are
separate stores; a bundle receipt never owns, acknowledges or deletes pending
events. On scope revocation, remove downloaded access but retain recoverable
unsent evidence. After an invalid cursor, fetch bootstrap WITHOUT If-None-Match (a fresh cursor
requires a 200 body), replace projections, then
resend the same pending event ids with the new cursor. Ingest deduplicates them.
[ASSUMPTION] Native atomic store integration is M-01; this backend exposes and
tests the recovery contract, not actual phone storage.

A revoked phone still has only its explicitly authorized one final sync upload:
it gets empty reviews and all nine typed arrays, null cursor/configuration versions
and next_change_at/capture_context/open_shift, and false has_more. Bootstrap never consumes or grants that
upload. No new operational effects are applied to in_review events here;
authorized acceptance and applying supported effects once are implemented by #113.

## Cursor v2 and compatibility

The signed payload is `{o, u, s, c, r}`: organization, courier, last delivered
review sequence, last delivered CourierChange sequence, and scope revision hash.
The revision hashes canonical EFFECTIVE membership/profile intersections with
only the relevant permission codes (`field.bootstrap`, `field_event.sync`),
keeping each action grant paired with both center and applicable quadrant scopes.
None/empty denies; all must be explicit. Grants from different profiles never
cross-combine. Scope is computed, not stored on the courier.

The hash also binds the monotonic `revision` of the membership and of each active assigned
profile, and `bundle_schema_version` (#196): restoring identical grants after a revocation, or
registering a new producer, invalidates every older cursor, because rows published while a courier
was outside the scope, or before a producer existed, have no CourierChange for that courier. The
phone recovers with `invalid_cursor` -> bootstrap. Unrelated profile edits cause one extra
bootstrap (accepted cost; correctness over bandwidth).

Missing c/r (v1), malformed, expired, foreign-owner or scope-mismatched tokens
return 400 invalid_cursor before any events in that request are ingested.
[ASSUMPTION] No production phone holds v1. Rollout requires regenerating clients
and supporting invalid_cursor -> bootstrap -> retry before deploying cursor v2.
Existing stored events/review items are unchanged; the new feed starts empty.
No token means an initial pull from both sequences zero. Bootstrap sets s=0 for
review-id replay/deduplication and c=max at its locked snapshot boundary.

Sync preserves its existing fields/result order and adds nine typed arrays under
`changes`, each entry `{sequence, action, resource_type, resource_id,
resource_version, data}`. Action is upsert or remove; remove data is empty.
It also adds nullable `changes.next_change_at`. field_event.sync gates upload and
review pull; field.bootstrap governs downloadable domain projections in BOTH the
snapshot and typed feed. A sync-only profile receives no typed projection rows.
This shared projection scope is essential: c=max from bootstrap must never skip
rows exposed only by a different action grant in sync. Both feeds independently page at
API_CURSOR_PAGE_SIZE, advancing s/c only to the last delivered row in that feed.
has_more is true if either feed has another visible row. Replaying an older cursor
may repeat entries: clients deduplicate by resource/version and review id.

## Paired current capture context (#289)

The optional, nullable root `capture_context` belongs to bootstrap and changes,
not a new BundleProducer or event envelope. Every current bootstrap 200 and normal
sync page emits an object; every field inside it is required:

| Field | Source, from the same captured ctx |
| --- | --- |
| schema_version | Fixed capture-metadata schema 1. |
| permission | Existing FIELD_EVENT_SYNC (`field_event.sync`) constant. |
| user_id / organization_id | ctx.user.pk / ctx.organization.pk for this authenticated, pinned batch. No mutable identity reread. |
| scope_revision | The exact computed revision used for bootstrap root/cursor or the returned changes cursor r. |
| grants | Every complete WorkScope in ctx.scope.grants containing FIELD_EVENT_SYNC, after member/profile intersection and government clamp. Canonical JSON ordering; no axis union. |

Each WorkScope has centers and quadrants with explicit mode none/selected/all and
canonical UUID ids. Empty selected and none deny the applicable dimension. All
requires an actual grant. The payload uses the existing MeScopeSerializer grammar
for each whole pair; effective_scope already normalizes saved scopes. Me's
independently folded display scope is never used. `grants: []`
is a complete known absence of capture grants (e.g. bootstrap-only readers), not
missing data. A sync-only caller still receives no domain rows without bootstrap
scope. No new permission code/default, admin profile read, Me query, session
secret, device token, assignment, GPS or original capture proof is emitted.

The root BOOTSTRAP_SCHEMA_VERSION advances 1→2. Outer schema_version remains the
opaque root/producers hash, with every individual producer schema/payload unchanged.
Scope revision already includes that boundary and captured configuration generations,
so old signed cursors fail before ingest and supported revoke→regrant does not
revalidate an earlier cursor. Bootstrap hashes the new context in bundle_version;
generated_at and cursor remain excluded, avoiding timestamp churn. A permission-only
generation change changes ETag without a geometry change. Each normal page repeats
its context, even when it has no rows; no feed row or timestamp watermark is added.

Ordinary HTTP omitted/null cursor is decoded to ChangesCursor(0,0,None): ctx is
captured and initial changes include metadata. A stream from zero is still not a
complete bootstrap. The explicit internal None branch, used by final upload,
does not capture ctx or pull and returns null. It grants no download/capture access.
Do not recapture ctx after ingest: a concurrent configuration commit may make this
response an earlier coherent observation, with its next pull detecting invalid_cursor.
The projector does no SQL or I/O and acquires no new locks after the courier lock.

### Consumer recovery and compatibility

The new DTO is additive/optional so old consumers retain their known fields and
opaque-schema handling. The intentional root boundary requires their existing
invalid_cursor→bootstrap recovery. A new consumer with an old/missing/unsupported
normal context must remain capture-unavailable. This does not certify every
historical draft APK or database lineage.

#138 owns strict decoding and local publication: only a validated full bootstrap
can atomically commit context, actual downloaded foundations, owner/session binding
and durable readiness through the existing DayStore writer. A delta or a context
alone cannot clear absent/legacy readiness. A later page can refresh only a matching
already hydrated revision, using equality rather than ordering hashes. Pending
readiness omits If-None-Match and survives offline, write failure, unexpected 304 and
restart; an ordinary 304 retains only its already proven same-owner cache. Known
empty grants deny capture without forcing endless bootstrap recovery.

On invalid_cursor/observed revoke, invalidate current authority before awaiting
recovery, retaining drafts, original rule/catalog/authority facts and outbox/evidence
UUIDs. Missing/null normal metadata where an observation is expected also makes
old context audit-only. A same-session internal no-pull null supplies no new
observation and cannot undo an invalidation. Final mode always blocks new capture;
null does not renew permission. Keep event receipts before existing full cleanup
and #222 retry. Projection publication remains separate from outbox settlement,
with idempotent replay rather than network/file I/O inside one giant transaction.

The local authority revision/CAS advances across absent/null and observed A→B→A
or regrant. It is independent of the server hash. A new login/session/device/issuer/
org or reinstall cannot reuse readiness or adopt old data from a username, same UUID,
matching grant hash or fresh Me alone. No immediate remote erasure is promised for
offline retained bytes; hide active cached access when revocation is observed.

For M09, join an actual physical/fixed point UUID to its real quadrant and center,
then require one complete matching grant at the capture/correction transaction
boundary under the applicable current/original policy. Downloaded rows/tasks,
retained GPS/Assignment, B17 history, B33 receipts and #287 advisory are not current
capture authority. Do not fabricate M08 bags/reuse/stock or rewrite captured events.
The backend addition implements none of those mobile/native integration gates.

## Bundle producer registry and EVERY change writer

Owning apps register `BundleProducer(key, schema_version, build, serializer)` via
`field_sync.producers.register()` in AppConfig.ready(). Allowed keys are exactly
the nine fixed sections; duplicate or unknown keys raise ImproperlyConfigured.
`build(ctx)` returns a deterministic list of dictionaries, using ctx.organization,
ctx.user, ctx.scope (paired EffectiveScope), ctx.now and ctx.permission. It MUST
filter by organization, courier assignment and both applicable scope dimensions.
Every raw row also carries `organization_id`, `center_id`, `quadrant_id` metadata
(null dimension only when genuinely inapplicable). The infrastructure checks
ownership/scope again BEFORE serializer projection. Metadata need not be exposed
by the producer serializer. Missing ownership metadata fails closed. The serializer
validates each emitted payload; invalid producer output is a configuration error.
Future dependency PRs must publish concrete section schemas and bump producer
schema_version whenever they change them. Current absent-domain sections are
open object arrays in OpenAPI; no invented domain payload/handler is claimed.

Map producers use MapManifestSerializer (or a subclass), with
`{asset_id, version, sha256, size_bytes, quadrant_id, licensed}`. They must include every required assigned asset, including failures; omitting one
while returning other complete assets would falsely imply readiness. Report
failed/unavailable assets with incomplete metadata (empty sha256/version or zero
size) or an empty section. Missing/incomplete/unlicensed assets keep
map_manifest_ready=false. True means server metadata is complete, not that the
phone has downloaded and verified it; native readiness also requires local
licensed asset/hash verification. No network/storage/tile downloads run here.

Since #461 the geography `map_manifests` producer emits one row per quadrant (change
`resource_id` = quadrant id, `resource_version` = content hash, so a void that moves the
version number back still replaces the phone's row). Phones key `day_map_manifest` by
quadrant and download `/api/v1/map-tiles/<code>/<version>.pmtiles?sha256=<hash>`.

EVERY CourierChange writer must use this sequence, in one database transaction:

1. Honor existing User -> Device -> DeviceSession -> TokenPair lock ordering.
2. Hold the actor's `lock_courier_batches(batch)` for sync. Geography web writers
   serialize Organization first and use `fanout_courier_changes` to take every
   affected courier lock before writing. See the shared fan-out rule below.
3. Write the domain projection and call append_courier_change(batch, ChangeInput(...))
   before committing; kind must have a registered producer. The service validates
   schema/scope/action and allocates max+1 for the organization/courier.
4. Keep the lock through commit. Never allocate outside it, publish later from an
   on_commit callback, use timestamp watermarks, or perform network/storage/mail
   under the lock. Scope loss invalidates the cursor; voids are upsert tombstones,
   never UPDATE/DELETE or remove. Future remove writers must send empty data.

A transaction-local connection marker guards append and rolls back with savepoints;
it cannot authorize a later transaction. CourierChange uses OrgScopedModel and
ImmutableMixin, a positive unique organization/courier/sequence constraint and
PostgreSQL insert-only trigger. Bootstrap reads max, builds every section and
issues its cursor in ONE transaction under that same try-lock. Bootstrap and sync
capture membership, user/organization activity and active assigned profiles from
ONE SQL statement: an ArraySubquery of same-organization profile snapshots is part
of the membership SELECT. Under READ COMMITTED, a transaction alone cannot prevent
a separate profile SELECT from observing a newer configuration than the membership.
The shared effective_scope algebra consumes these captured profiles without another
query, preserving government restrictions and paired grants. No Organization row
lock is taken here: configuration writers lock Organization before their targets,
and taking that lock after the courier lock would add a reverse lock-order edge.
See [Django ArraySubquery](https://docs.djangoproject.com/en/5.2/ref/contrib/postgres/expressions/)
and [PostgreSQL READ COMMITTED](https://www.postgresql.org/docs/18/transaction-iso.html#XACT-READ-COMMITTED).
Sync captures one effective context under the courier lock, validates scope,
ingests and pulls with that SAME context/revision inside the transaction. It must
not recompute r after ingest: a concurrent configuration commit must leave the
issued old revision detectable on the next pull, requiring bootstrap to remove
revoked projections. Thus no compliant writer can commit
a sequence behind an already-issued cursor. Try-lock/lock-timeout contention maps
to retryable 429 sync_in_progress with Retry-After; the request has no partial effect.

## Bootstrap / cursor error table

| HTTP | code | Recovery / effect |
| --- | --- | --- |
| 400 | invalid_cursor | No ingest. Bootstrap, preserve drafts/outbox, retry pending ids. Includes v1/expired/scope change. |
| 401 | not_authenticated / invalid_token / token_expired | Obtain a live device session; session cookie alone is insufficient. |
| 401 | session_revoked | No bootstrap; existing final-upload rules apply only to sync. |
| 403 | permission_denied / no_active_membership | No entitlement; refresh membership permissions. A 304 never bypasses this. |
| 429 | sync_in_progress | Retry after Retry-After; no partial writes or cursor advancement. |

These are existing batch/auth codes, not new event result codes. Locale catalogs
are unchanged. Foreign producer rows and changes are omitted without revealing
object existence; this adds no admin list/void/dependent-correction workflow.


## Geography and ovitrap producers (#196)

The three appended sections have concrete snapshot AND change payload schemas.
The entry envelope remains `{sequence, action, resource_type, resource_id,
resource_version, data}`; all writers in #196 emit `upsert` only. The prior six
section keys retain their order and contracts, including empty absent-domain sections.
All producers start at schema_version 1. Registration in geography/ovitraps
AppConfig.ready changes the existing bundle_schema_version hash without changing
cursor v2. Revoked final upload returns nine empty arrays.

| Section / registration owner | resource_type | Snapshot / upsert data |
| --- | --- | --- |
| quadrants / geography | quadrant or block | id, code, center_id, quadrant_id, revision (highest published revision); quadrant_id is the quadrant itself for quadrant rows |
| sampling_points / geography | sampling_point | id, code, block_id, quadrant_id, location [longitude, latitude], is_retired, version (highest PointVersion) |
| ovitraps / ovitraps | ovitrap | id = client_uuid, client_uuid, code, sampling_point_id, point_version (immutable placement PointVersion UUID), sampling_point_version (current numeric revision), version, placed_at, reading_id, finding_code, paddle_present, has_eggs, checked_at, is_lagged, placement_voided, voided, voided_resource_type, voided_event_id, void_reason_code, voided_at |

No polygon is needed to place a point: the phone receives its WGS84 location;
server capture gates retain historical geometry/location authority. References
therefore carry revision numbers, not geometry. No other courier's identity,
name, device, GPS trail, bag/lab data or numeric egg count is exposed.
`has_eggs` is Yes/No, or null when no egg paddle/check exists. Latest state is the
latest NON-voided reading ordered by `(device_time, event_id)` descending; it is
not receipt order. Missing check fields are null, including paddle_present and
is_lagged. A pending check is compared using the same order before its FieldEvent
is inserted by the pipeline. Older offline checks cannot overwrite newer state.

`resource_version` is the decimal point version or quadrant/block revision.
For ovitraps it equals data.version: SHA-256 of placement event UUID,
placement-void state, append-only reading/void lifecycle revision counts and the
current point version. These are internal domain revision counters, never egg
counts. Every applied check (including a backdated one), correction or point
revision changes the token; pulls and bootstrap compute the same token, independent
of wall clocks and refresh times. Immutable placement point_version is retained.

### Tombstones and immutable scope (D4, D7b)

Voiding placement or reading emits an ovitrap upsert and retains the identity in
bootstrap. `placement_voided` says whether the placement itself is voided.
`voided` indicates a retained correction marker; `voided_resource_type` identifies
placement/reading, and `voided_event_id` identifies the SOURCE FieldEvent that was
voided (distinct from reading_id, an OvitrapReading UUID). void_reason_code and
voided_at are explicit; no author's identity or free-text reason is downloaded.
The latest correction marker stays in bootstrap even after a replacement check.
A reading tombstone carries the recomputed latest unvoided state, or nulls when
none remains. placement_voided=false means such a reading correction does not
void the whole ovitrap. Existing readings still block placement void (#111). Voiding a reviewed event
with no operational placement/reading preserves OvitrapVoid history and emits no
projection: there is no downloaded row to correct.

SamplingPoint.block and Block.quadrant are immutable: a point never transfers
between quadrants or centers. Quadrant republish upserts its revision plus each
point changed by keep/move/remove resolutions and its ovitraps. Here move relocates
inside the same block identity; remove retires the point (`is_retired=true`),
without deleting it. Unchanged points produce no redundant changes. Block and
point creation/publication also emit their exact written versions. No move writer
or scope-remove fan-out is added. Loss of an effective grant is handled by the
existing scope revision r -> invalid_cursor -> bootstrap replacement (#110),
which removes inaccessible projections while preserving independent drafts/outbox.

### Shared transactional fan-out (D6)

`field_sync.services.fanout_courier_changes(FanoutScope(...))` is the only fan-out
helper. Domains call it inside their domain write transaction; field_sync imports
no domain producer/writer. All organization writers serialize configuration with
Organization FOR NO KEY UPDATE. The helper captures active memberships, active
user/organization and same-organization active assigned profiles using the same
single-statement scope snapshots as bootstrap. It reuses effective_scope (including
government restrictions) and requires one paired field.bootstrap grant covering
BOTH the current center and quadrant. Sync permission alone never downloads rows.
No live membership means no recipient, even if an old session remains.

[ASSUMPTION] SYNC_MAX_FANOUT_COURIERS defaults to 1000, must be positive and is
configurable by environment. To bound work before scope evaluation it caps active
candidate memberships with an active assigned field.bootstrap profile in the
organization, not only those passing the final center/quadrant intersection.
The query fetches at most cap + 1. Exceeding the cap fails closed with HTTP 503
fanout_limit_exceeded, before domain writes, with no partial feed. Operators must
size the cap for the pilot organization; there is no background delivery fallback.

Account locks retain User -> Device -> DeviceSession -> TokenPair. Sync already
holds the actor's courier advisory lock, then takes Organization and the existing
point/ovitrap/void-target locks. The helper takes remaining recipient try-locks in
ascending `(advisory_key, user_id)` order, skipping transaction-local markers for
ALL already-held locks (including actor, earlier events and savepoint-safe locks).
Geography takes Organization -> all recipient try-locks -> Quadrant -> descendants.
These additional locks NEVER wait; they cannot create a wait cycle across the
different domain entry paths. No later account locks are taken. Any failed try-lock
raises the existing retryable 429 sync_in_progress/Retry-After and rolls back the
whole write; event-savepoint rejection also rolls back every feed append.

Only after ALL recipients are locked does the caller insert domain effects and
append one CourierChange per row/recipient with a per-courier CourierContext.
That context carries organization/user, without fabricating a web device.
The generic void pipeline has already marked its source FieldEvent inside the
same savepoint before invoking on_void; contention rolls that marker back too.
Lock markers survive only their transaction and roll back with savepoints. Locks
remain held through commit. No on_commit delivery, network, Celery or timestamp
watermark is involved. A bootstrap under the same courier lock either includes
the committed row with c >= its change, or receives that change on a subsequent
pull. Replayed event IDs short-circuit the handler and append nothing; subsequent
pulls using the returned cursor do not repeat delivered changes.

Selectors apply organization and both paired dimensions in SQL before reading
rows; raw rows also carry organization_id/center_id/quadrant_id for ctx.includes.
Joined identities and correlated latest-state subqueries keep the three producer
builds to at most four SELECTs regardless of row count (two reference queries,
one point query, one ovitrap query). This bound excludes existing catalog/rules,
permission capture and cursor queries. The regression grows points and readings.

### Existing catalog and rule snapshots (D2)

No fourth producer is added. build_catalog_snapshot includes every catalog with
active items: seeded ovitrap-finding, paddle-type and void-reason are covered.
build_rules_snapshot includes every RuleParameter and its value in force, including
max_distance_to_point_m, max_gps_accuracy_m and speed_lock_kmh required by ovitrap
capture, and min_distance_same_block_m for geography. Unconfigured values remain
null, as before. These snapshots are delivered by /field/catalog/ and /field/rules/;
changes.catalog_version/rules_version/next_change_at signal refresh. Capture still
uses archived catalogs and historical rules. No missing required snapshot key was
found in the selectors/seeds; this is not a claim that every organization has
configured values for every key.

### Migration and verification boundary

field_sync migration 0006 adds the expanded kind CHECK as NOT VALID, validates it
in a separate operation, then swaps names; existing history is never rewritten.
The migration is non-atomic so the validation scan does not retain the initial
ACCESS EXCLUSIVE add-constraint lock. Reverse restores the old CHECK transactionally
and then drops the temporary expanded CHECK. It refuses incompatible new-kind
history instead of deleting or transforming it; downgrade before producing those
rows, or retain the expanded schema. Actual application/reversal and advisory-lock
behavior require PostgreSQL verification by the lead.

API generation remains `npm run api:generate` (scripts/generate-api-client.mjs):
validate/export OpenAPI via spectacular, then generate packages/api-client types.
This backend-only work does not hand-edit generated files. The lead must regenerate
both artifacts before integration; its script's database placeholder must not be
used to connect to host 5432 in this worktree.


## Ovitrap lifecycle (#112, B-15)

ovitraps registers three schema-1 handlers, all through field_event.sync and the
existing review pipeline/savepoint:

| Type | Strict payload |
| --- | --- |
| ovitrap.replace | {ovitrap_id: physical UUID, replacement_id: unused phone UUID, reason_code, other_text?, evidence_ids: UUID[]} |
| ovitrap.relocate | {ovitrap_id: physical UUID, proposed_location: [longitude, latitude], reason_code, other_text?, evidence_ids: UUID[]} |
| ovitrap.remove | {ovitrap_id: physical UUID, reason_code, other_text?, is_recovered: boolean, evidence_ids: UUID[]} |

Unknown keys and numeric physical UUIDs reject as invalid_payload; physical IDs
use UUID strings. UUID evidence is opaque/unverified, max
100; absence is a review blocker, never silent acceptance. Valid finite WGS84
proposed_location does not alter approved geometry. All three resolve their reason
from the exact archived delivered catalog: replacement-reason, relocation-reason,
removal-reason. Other requires text and regular choices forbid it. Archived labels,
original envelope, applied historical rules/version ids and both timestamps survive.

| Result code | Outcome / next step |
| --- | --- |
| `ovitrap_stale_identity` | in_review, no effects: retired/replaced physical identity, pre-placement capture or already-used replacement UUID; supervisor reconciliation retains evidence. |
| `ovitrap_evidence_required` | in_review, no effects: no photo/evidence references; preserve pending attachments for review. |

Existing ovitrap_inaccessible is the shared unknown/foreign/ungranted rejection.
Existing catalog/GPS/rule/distance/speed/point and invalid_payload codes remain as
listed for B-14. All declared codes have sync.result.* entries in es-MX/en and are
checked by test_sync_registry (no duplicate registry tests). All review signals,
including clock/shift/final upload, precede new identities, proposals, removals,
incident links and feed appends. B-22 acceptance and B-33 proposal decisions are
separate writers; original FieldEvent status and evidence are never rewritten.

Replacement creates a new physical identity at the same fixed point plus lineage;
removed/replaced identities stay searchable. Removal retires the identity; accepted
abandoned/removed findings and unrecovered removals reserve one incident-link marker
per physical trap via constraint+savepoint. No incident app or stock effects exist.
Unrecovered state is available to the future closure selector until explicit
supervisor resolution (#217, POST /ovitrap-removals/{id}/resolve/). A resolution
clears only its removal's blocker and remains a retained dependent that blocks
source void using ovitrap_void_blocked. Recovery/event/evidence and unique incident
markers remain immutable; physical history exposes the independent resolution.
No new sync event, courier projection or implemented quadrant-closure route exists.
Voids use record.void, normalize 10..1000 text and append OvitrapVoid. Dependents on
new replacement identities/proposals or competing placement after removal block the
void with safe scoped IDs and preserve every source/dependent row.

User -> Device -> DeviceSession -> TokenPair precede the actor courier try-lock.
Organization NO KEY UPDATE serializes configuration; shared fan-out tries remaining
recipient locks before SamplingPoint NO KEY UPDATE and old Ovitrap. New identity
insertion follows old-identity locking. Try-lock contention is retryable 429 with
Retry-After and atomic rollback; row/deferred-FK waits retain timeout/deadlock mapping.
No network/storage/mail under locks. Replacement emits old/new upserts; removal emits
a retired upsert; proposal emits nothing. Courier schema 1 adds optional is_retired
(default false for old payloads) without changing existing field meanings. Version
hashes include nonvoided lineage/removal event UUIDs; pending source handling keeps
feed and subsequent bootstrap consistent. Details: ADR 120 and lifecycle/README.md.

## Scoped incident capture (#104 / B-06)

`incident.report` v1 payload is `{type_id, description, evidence_ids?: UUID[],
resource_ref?: {kind: motorcycle|ovitrap_marker, id},
scope?: {center_id, quadrant_id?}}`. `type_id` pins an immutable
IncidentTypeVersion UUID, not the stable CatalogItem. `emergency.accident` v1
uses `{description, gps?: {lat,lng}, evidence_ids?: UUID[], resource_ref?, scope?}`
and the explicitly configured critical emergency-accident type. GPS is evidence,
never an authorization/scope inference. Evidence defaults to an empty list.

Scope derives from a typed resource, an explicit validated center/quadrant, or the
sender's named shift motorcycle. Supplied resource and scope must agree. Original
minimal captures without unambiguous scope remain reviewable private evidence;
they do not create an Incident. Each source requires current incident.create AND
field_event.sync with paired scope. Type configuration pins the SLA, chain,
severity and evidence requirements; no sample-screen defaults are invented.

| Code | Verdict / client consequence |
| --- | --- |
| `incident_configuration_unavailable` | In review: missing/ineligible named terminal, inactive or unavailable configuration. A stale offline version never falls back to unrelated global owners. |
| `incident_scope_unavailable` | In review: no verified work scope. A report with no shift and no explicit scope/resource is scoped to the courier's one granted active center instead (decision 215); with none or several it stays here. Keep capture/evidence for authorized review. |
| `incident_inaccessible` | Rejected: unknown, foreign or unauthorized reference; no existence disclosure. |
| `incident_evidence_required` | In review: missing/unfinished/other-case required photo evidence. Keep local files and retry their independent upload. |

### Offline incident replies (#327)

`incident.comment` v1 payload is `{incident_id, text}` (text 1–4000 characters after
trimming). It appends one `comment` IncidentEvent at the current revision of one of
the sender's own incidents (see `GET /incidents/mine/`) and links it to the source
FieldEvent through `IncidentCommentSource`. The client UUID is the event id, so a
replay after a lost response returns the stored result and never adds a second
comment, even when the case closed meanwhile. The FieldEvent keeps the original
`device_time`; the feed exposes it on the comment. The handler opts out of the shift
envelope check: a reply is not shift work. An existing review_code (clock skew,
final upload) still keeps the reply `in_review` without effects; its review
adapter applies it exactly once on acceptance, and a void decision leaves the source
voided with its reason. Review scope is the incident's center/quadrant. It needs current
`incident.read` (own feed) and `incident.create` on the incident's center/quadrant.

| Code | Verdict / client consequence |
| --- | --- |
| `incident_inaccessible` | Rejected: not one of the sender's own incidents in current scope. |
| `incident_comment_closed` | Rejected: the case is closed or voided; the reply stays on the phone as rejected. |

Existing review_code (clock/final upload/shift) wins before operational writes.
New in_review captures have no Incident, owner, blocker or escalation effects.
After immutable FieldEvent/ReviewItem insertion, declared #102 upload UUIDs can
bind independently of operational readiness, in either arrival order. Later
finalization never accepts/replays the event or changes its original status.
Authorized acceptance remains #113. Current parent read/history policy controls
private downloads, including authorized voided history; review-only source reads
also require current review_item.read in that exact scope.

Committed critical emergency sources can produce minimal, scoped **audit** intents
referencing ReviewItem even while in_review; this does not assert an operational
incident or delivery. Missing scope stays pending, never broadcast. Committed
IncidentEvent and severe MotorcycleBlockEvent are the other concrete B-07 causes.
Task dispatch occurs after commit; publication receipts/intents dedupe retries.
Recovery uses bounded (created_at,id) pages that advance even over pending causes.
No storage/network/mail under sync locks and no new sync projection is introduced.
record.void retains linked incident/history; incident closure resolves owned holds
only and does not compensate other domain facts. See ADR 133 and incidents/README.md.

## Signed facility custody (#106 / B-09)

`transfer.dispatch` schema1 carries transfer_id plus command_id, expected_revision
and signature_upload_id. `transfer.receive` schema1 adds the closed scanned union,
missing assertions/photo coverage and evidence_ids. An unidentified_extra scan adds optional
note, evidence_ids and replaced_by_line_id (observation only, no discrepancy), and optional
condition_readings[] are recorded at the destination inside the receipt (#454). Optional dispatch_source_event_id
names the real same-transfer dispatch FieldEvent. These two families explicitly use
checks_shift=False; facility custody has no Shift contract. They are distinct from
future supplies.receive/B10. Current field_event.sync and the actual transfer action
each need ONE binding over both endpoints/all line pairs. Global identity/device/
session, clock and final-upload gates remain. No role/GPS/measurement grants custody.

| Code | Verdict / client consequence |
| --- | --- |
| `transfer_inaccessible` | Rejected: unknown/foreign/unauthorized real transfer/source; no existence disclosure. |
| `transfer_state_conflict` | In review: unavailable signed dispatch, stale command/state or conflicting receipt assertions. Keep original capture/signature. |
| `transfer_evidence_required` | In review: unfinished/missing/reused/wrong-actor signature/photo. Keep pending files for independent upload. |
| `transfer_safety_blocked` | In review: mandatory current expiry/type/protocol/storage/condition/hold policy prevents effects. |
| `transfer_void_blocked` | Rejected correction: stock/dependents lack exact supported compensation; retain old signed effects/history. |

NEW in_review sources retain original FieldEvent/ReviewItem, payload hash, both
clocks/rules/catalog/evidence declarations and selected immutable capture facts
with ZERO operational TransferEvent/StockOperation/hold/success receipts. Canonical113
later applies once with genuine original authority, current reviewer action+decide
and current mandatory safety. Different sender/receiver authors use transfer_source
only for an exact real same-transfer effective dispatch/link/hash/typed child
subject. No source is invented and no child is automatically replayed. Original
ingest status/time/payload stay unchanged after the canonical effect receipt.

Handler effects precede FieldEvent storage: declared UUID/hash is retained first,
and append-only TransferSourceLink is completed after the REAL source and primary
evidence exist. Reviewed linkage follows the canonical effect receipt. Signature
and photo uploads keep actual FieldEvent primary parent plus secondary custody refs;
byte finalization never accepts a source. HTTP invents no source/courier recipient.

The ONE existing history producer advances schema2→3 for transfer_custody. Its id
is immutable TransferEvent UUID, separate transfer_id names the parent, and phase
dispatch|receive/revision/hash/source verdict/void flag/subjects are shared by
changes/bootstrap after current complete-vector scope and before paging. Only
real original source couriers receive records. Old review/shift/relocation shapes
stay exact. Internal publication receipts dedupe persistence, not delivery.

record.void invokes the actual custody owner and preserves old manifests/legs.
No-effects cancellation or exact PRIOR supported return compensation is allowed;
consumed/unsupported dependents stay blocked. ack_missing is not return proof.
Canonical reason_code/Other and normalized10-visible/1000-max note apply to EVERY
transfer void without changing other owners' resolver. No old leg leaves SUM.
See backend/inventory/transfers/README.md for the HTTP contract and test ownership.

## Laboratory result history (#114)

Lab adds no courier event type or sync writer. Authenticated server commands retain
real Bag/Reading/source identity and exact command results. Unknown codes create
nothing. Recount requests are durable, but independent execution belongs to #115.

The ONE history producer advances from 3 to 4. Its additive Lab variants are
lab_receipt, lab_discrepancy, lab_count, lab_rejection and lab_void. id is the actual
Lab fact UUID, with real bag_id/reading_id/source_event_id, original source clocks,
author, result/QA/configuration state and current subject vector. System QA causes
update the genuine human count's projection; they forge no human QA action or
FieldEvent. The public publisher still owns CourierChange plus publication-receipt
version deduplication, and recipients are authentic prepared original collectors.

All four old review/shift/relocation/transfer mappings, refs, whole-transfer scope,
root schema2/capture_context and other producer versions remain. The outer hash is
opaque. Current source/recipient FIELD_BOOTSTRAP authority filters before cursor,
LIMIT, bootstrap and changes. Persistence during download loss grants no access;
a later regrant sees the updated retained projection. Nothing here proves courier
delivery or implements a Lab screen, count on the phone, or independent QA execution.

## Community activity schema1 (B34 / #127)

`community.activity` uses the closed aggregate fields
`{type_id,zone_id,attendance,agreements,other_text?,incident_id?}`; event UUID supplies
command_id. Zone is a real Block; type is a community-activity-type CatalogItem
from the exact delivered catalog snapshot. Other requires text and unsupported
photo-required purposes remain configuration-unavailable/review with zero effects.
No resident records, attendance lists or routine attachment purpose are accepted.

Current field_event.sync AND community_activity.create must cover the complete
actual pair before pending/dependency diversion, and are rechecked under the Org
arbiter. Default shift checks, global clock/final-upload gates and rollback remain.
An in_review source has no Activity/event/receipt/link/totals/history effect; B17
acceptance uses the original historical domain+sync proof and captured facts once.
The original ingest status/clocks are never rewritten. A real record.void requires
community_activity.void; canceling an unapplied known source retains an exact source
cancellation audit without inventing an Activity or zero attendance.

B34 replay additionally requires its exact retained source frame/hash and current
paired domain permission. Missing original proof fails closed, rather than the
legacy warning-only body mismatch behavior. HTTP/source UUID reuse conflicts;
an HTTP command never becomes a source or takes a different source parent.

| Code | Meaning |
| --- | --- |
| `community_inaccessible` | Rejected: unknown, foreign or unauthorized actual Block/type/Incident reference. |
| `community_command_conflict` | Rejected: immutable command identity/body/target/origin conflicts. |
| `community_catalog_unavailable` | Review: original delivered catalog cannot be proved. |
| `community_catalog_deactivated` | Review: retained selected type is inactive. |
| `community_configuration_unavailable` | Review: required capture purpose has no supported routine-activity proof. |
| `community_zone_unavailable` | Review: original BlockVersion cannot be proved. |
| `community_state_conflict` | Rejected: unsafe lifecycle/void state; preserve original facts. |

The existing single history producer advances4→5 and adds only
`kind:community_activity`: actual activity/event/command/type/Block/version/date/
attendance/revision/void fields, genuine original source clocks and subjects. It
excludes agreements, Other wording and Incident identities. Source links are made
after actual persistence, including review's same-transaction effect receipt. A
later web void of a field-backed activity publishes the latest tombstone once under
the preplanned original courier lock. HTTP-only activities have no invented recipient.
Current community_activity.read plus the existing full subject permission filter
precede LIMIT/cursor/bootstrap. The payload builder is shared by bootstrap/changes;
persisting during revocation is not a read grant. Root bootstrap2, capture_context,
other producer versions and the six current upload parents remain unchanged.

## Signed courier supply sources (#107)

The registered schema1 sources supplies.receive and supplies.reconcile use the
same authenticated ingestion/review lifecycle and normal shift checks. Receipt
payload: command_id, assignment_id, expected_revision (reconciliation),
plan_revision, release_id, signature_upload_id, actual_lines of
{id,release_line_id,quantity}, discrepancies[]. Actual zero is valid. A changed
plan keeps the signed original observation in review with no operational effects.
Acceptance needs original context, current actor/original-author/reviewer paired
authority and genuine release/source proof; it cannot fabricate missing proof.

Reconcile payload: command_id, assignment_id, expected_revision and used/returned/
shrinkage deltas. Each row references receipt_line_id and receipt_source_event_id.
Used rows carry quantity, work_kind field_event with real work_source_id OR manual
with manual_reason, plus exact transit_policy_id and transit_evidence_ids. Both
require the actual pinned active named procedure and review of original transit
proof; no storage Location or on-hand safety reading is invented for courier use.
Returns carry real destination_id and quantity, and give zero destination credit.
Shrinkage carries reason_code, normalized reason and nonempty evidence_ids. Empty
file-free returns do not require field.upload; real files require it independently.

New result codes: supply_inaccessible (opaque rejection), supply_void_blocked
(dependent/current-custodian rejection), supply_assignment_changed,
supply_state_conflict, supply_evidence_required and supply_transit_unavailable
(retained review with zero NEW effects). The registry keys are
`supply_inaccessible`, `supply_void_blocked`, `supply_assignment_changed`,
`supply_state_conflict`, `supply_evidence_required` and `supply_transit_unavailable`.
An inactive selected canonical reason uses existing void_reason_code_deactivated;
invalid reason input stays per-event invalid_payload. Every B10 void reason has
the feature-specific10-visible/1000-stored limit, retaining global normalization.

Actual command/event/line UUIDs, exact payload hashes, original ingest verdicts,
device/server clocks and rule/catalog pins are retained. Duplicate source IDs
recheck current action/self/full-vector authority before returning the saved
verdict; changed content does not repost. Cross-source deltas use the genuine
same-author supplies.receive dependency, without expanding other review families.
Generic record.void calls the concrete current-custody compensation hook; consumed
material or dependent declarations require their real correction first or safe409/
supply_void_blocked. No DELETE, status rewrite or second history publisher exists.

Supplies producer1 now projects actual own assignments/releases/receipts/frame and
justification facts. History advances5→6 with eight typed supply kinds; root
bootstrap remains2 and all old kinds stay intact. Current complete-vector/own-action
filtering happens before serialization, count and cursor LIMIT. The new own codes
participate in scope_revision; clients must use existing capture readiness and
bootstrap invalidation on scope changes. Hiding a delta is not deletion or renewed
authority for a cached assignment. Signed source/evidence audit remains retained;
revoked release eligibility does not invent a restriction on factual return review.

Preparation closes over all authentic actor/courier/historical authors and known
source FEs BEFORE sorted Users→Device→Session→Pair→known FEs→Organization arbiter
→planned courier TRY→domain→Uploads. Changed closure aborts for fresh preparation
outside retained locks. Final upload uses the ONE existing lifecycle/savepoint and
fresh eligibility precedence; no new device bridge or transport grant is implied.

## Independent Lab delivery (#115)

Independent observation/adjudication and physical paddle commands are authenticated
Lab HTTP actions, not new FieldEvents, result codes or an offline queue writer.
The SAME history producer advances6→7, adding lab_recount, lab_adjudication and
lab_paddle_reuse while preserving the18 old kinds, root bootstrap2 and supplies1.
Each new history UUID is its actual immutable typed fact, with original first/
request/source identity rather than a made-up review or shift record.

Current complete Lab numeric authority and the central blind predicate apply
before bootstrap serialization and changes LIMIT. Hidden first-result/inferred
status payloads cannot affect paging/count/order. Actual selected delivery records
an immutable actor/count disclosure receipt, even if that actor currently lacks a
recount grant. History storage remains unchanged and is not proof of device delivery.
The existing private scope/readiness revision includes actual own observation
eligibility; clients use the existing rebootstrap/retention invalidation when it
changes. No new cursor version or phantom removal is introduced. Root/other
producer versions and old history wire shapes remain unchanged.

Late real QA after physical treatment remains awaiting_material, without an
invented observation, erased request, stock restoration or automatic resubmission.
See api-conventions.md and lab/README.md for current paired actions, exact saved
replies, external legacy assessments and genuine stock/evidence receipts.

## Revalidated releases (#116 / B-20)

`release.record` schema1 declares permit_id, release_device_id, lot_id, positive
decimal quantity, schedule_task_id, training_version and evidence_ids. Envelope
shift, GPS, rules_version and catalog_version are required. Capture is retained
evidence; offline success never grants server release authorization.

The server uses the actual official PermitVersion/PermitType requirements at
capture and checks current suspension, validity and official zone again. Current
and capture-time canonical People eligibility must both accept the declared
training version. Capture assessment excludes qualification facts recorded after
device_time, even when later backdated. GPS must satisfy each applicable explicit
accuracy threshold. Equipment uses its latest immutable lifecycle revision;
inactive or terminal retired status blocks ingestion and later acceptance.
The actual action=release task must belong to this courier, local capture day and
permit; it cannot already be consumed. `/permits/{id}/schedule/` creates that
explicit task/version binding. Task, binding and matching capture-time ownership
must already exist by device_time, and the current owner must still match. Review
preserves those exact original task/binding/owner pins. Risk-generated place/check
work is insufficient.
Planning requires the courier's current paired sync and bootstrap grants. Later
bootstrap loss suppresses assignment completion publication without inventing a
physical release denial or exposing a task outside current download scope.

| `status` | `code` | Meaning |
| --- | --- | --- |
| rejected | `release_inaccessible` | Missing or unauthorized permit/reference; no foreign existence disclosure. |
| rejected | `release_permit_expired` | Capture-time or current permit validity is unavailable or expired. |
| rejected | `release_permit_suspended` | The permit identity has a retained suspension. |
| rejected | `release_zone_invalid` | GPS lies outside an applicable official permit polygon. |
| rejected | `release_training_invalid` | Capture-time/current training or the declared training pin is invalid. |
| rejected | `release_schedule_invalid` | No matching authorized, owned, unconsumed explicit release task. |
| rejected | `release_lot_blocked` | Lot expiry, holds, incomplete biological provenance or unsupported transit policy blocks release. |
| rejected | `release_stock_unavailable` | No sufficient genuine courier receipt/custody or unchanged original source pin. |
| rejected | `release_gps_unusable` | Missing, nonfinite, nonpositive or insufficiently accurate GPS. |
| rejected | `release_configuration_unavailable` | Required explicit requirements or envelope configuration pins are missing. |
| rejected | `release_device_unavailable` | Equipment is currently inactive/retired, absent or does not match the actual permit/source-lot context. |
| rejected | `release_evidence_required` | Original declared release evidence is not verified and eligible for this source. |
| rejected | `release_void_blocked` | Physical consumption must remain; no automatic stock reversal. |
| in_review | `release_transit_review_required` | Existing manual_evidence_review policy requires source-bound authorized review of verified transit evidence. |

Invalid permit/training/zone/GPS/lot safety is a critical rejection with no override
path. The adapter only acknowledges clock_skew, final_upload_after_revoke,
causal_parent_pending and release_transit_review_required. It never converts a
rejected source into validity. A fresh in_review source has no Release, stock
debit or task-completion effect. Acceptance retains the exact original regulatory,
training, receipt/unit/lot/policy and evidence pins, rechecks current safety and
applies once through the existing review receipt. Original ingest status, both
timestamps, payload hash and rule/catalog provenance are unchanged.
Release relation IDs are UUID strings. Supported textual spellings compare by UUID
identity in the deferred proof; the original JSON and its hash remain unchanged.
Numeric or boolean UUID inputs are invalid payloads.

The one canonical inventory ledger uses source_kind=release_record with the
actual Release and credited SupplyReceiptLine. Its negative same-custodian leg
reduces both receipt remaining quantity and reconciliation availability; retry
cannot consume again. No alternate ledger, fabricated assignment or stock credit
is created. Required evidence uses the existing FieldEvent attachment parent and
current whole-vector scope; downloads require current release.read and, for a
pending source, review_item.read.
Reasoned `record.void` can cancel an unapplied in-review declaration, retaining its
source and evidence. Once a real Release exists, physical custody is preserved and
the correction returns `release_void_blocked` rather than reversing consumption.

Prepared locks retain sorted authentic Users, Device/DeviceSession/TokenPair,
known source FieldEvents, Organization NO KEY UPDATE NOWAIT, courier try-locks,
the permit and domain/stock locks, then sorted Uploads through source/effect commit.
No late account/source lock or network/storage/mail operation occurs under domain
locks. Suspension uses the same permit arbiter; a concurrent loser returns a
retryable429, and a retry sees committed suspension before any consumption.

The permits2 producer emits current official geometry/requirements/validity and
coded blockers, with scoped transactional upserts on permit writes/suspension.
Suspension also retains scoped courier/coordinator recipient facts with explicit
delivery_unavailable; persistence and feed publication do not establish external
notification delivery. Assignments4 adds release tasks/completion; root2,
history7 and supplies1 stay unchanged. Producer-boundary changes require a full
bootstrap before clients resume with the new cursor.

### Own cached release prerequisites (#139)

Permits2 adds nullable `capture` with observed `as_of`, stable `version`, actual
scoped devices/current status/source lot, genuine owned ReleaseSchedule bindings
and effective own receipt custody. Both `field.bootstrap` and `field_event.sync`
must cover the real permit pair; no new grant or broad inventory read is implied.
Each custody row includes exact remaining/ledger-minimum quantity, unit/piece,
receipt/source/assignment/shift/day pins, source/current lot version and expiry,
actual transit policy/proof_roles, `requires_evidence` and B20 transit blockers.
`accounted_release_event_ids` proves exact original source UUIDs already debited
on this real receipt; local reservations need this or an authentic terminal
disposition, never a changed digest or rewritten ingest status.
Rows keep receipt UUID order. The client matches its exact shift or null-shift
assignment local day, then uses the first sufficient candidate; unsafe candidates
cannot be skipped. Device, binding, ownership and receipt clocks cannot be after
capture. Existing eligibility1 supplies only the original self qualification pins.

The prepared same-scope read cache contributes a stable dependency hash to the
existing scope revision. Device/status, authored scheduling, lot/policy/safety or actual
custody changes require full rebootstrap through invalid_cursor, without new
CourierChange kinds, migrations, outbox writers or publication in other apps.
Regulatory base permit deltas carry `capture:null` and cannot hydrate capture.
Observation `as_of` is excluded from capture and semantic bootstrap content hashes
so unchanged facts still return304; crossing an actual expiry changes blockers and
the dependency revision. Original saved event UUID/envelope/evidence survive
recovery. Current server safety and original-source review remain authoritative.

### Bounded capture rebuilding and eligibility receipts (#360)

Release capture payloads reuse the scheduling download boundary: from the current
organization-local epi week onward. Their latest ownership and genuine release
are prefetched, so adding tasks or retained task history adds no per-task queries.
The authority digest uses the latest own paired release tasks without a time
cutoff.

Sample reading/release candidates retain effective own samples awaiting reception,
regardless of age. Fully received sources leave the next snapshot. [ASSUMPTION]
Only reading/release sources without a sample use the current and previous local
epi weeks, based on original device time. Historical validation/replay has no new
acceptance cutoff.
[ASSUMPTION] Downloadable lot candidates reuse inventory's active-supply/nonexpired
status, preserving old live stock; only the latest observed and earliest future
lot revisions are loaded. Weekly cutoffs and lot expiry never expire a downloaded
snapshot: bounds only reduce new candidates, while ingest remains authoritative.
Sample receipts are permanent delivery facts for samples retained by the phone.
One query selects all receipts whose sample was created by this courier, without
a reception-time or visible-source filter. Each retains the same minimal
`{sample_id,event_id,received_at}` payload and current authorization checks.
Never drop a fact that the phone still needs, even after its capture source leaves
the candidate snapshot.

R2-B1 regression: a sample collected on February 4 and received on February 9 must
still include its receipt when pulled on February 23, through an old cursor, the
latest cursor or bootstrap. The phone retains samples but replaces the receipt
snapshot; dropping this receipt would restore delivery-pending status indefinitely
even though the PostgreSQL receipt still exists. No mobile change is required.

Candidate source/receipt content does not change the cursor revision. Real method
authority and this courier's release visibility remain bound, including ownership
changes; an organization-wide scheduling revision does not invalidate unrelated
couriers. The revised cursor projection invalidates pre-rollout cursors once and
requires full bootstrap before normal pulls resume, preserving local captures and
the transactional outbox.

Eligibility receipts keep a separate revision of captured grants, configuration
generations and schemas. Lab, release and sample authority remain part of the
sync cursor revision, but capture-only changes mint no new eligibility receipt
or eligibility feed row. Existing immutable receipts and their original feed
proof remain unchanged; the first publication after rollout may issue one new
receipt per assessment for the new revision. No model, payload shape, producer schema or lock
order changes. Reads acquire no NOWAIT locks; contention keeps the existing
retryable `429 sync_in_progress` mapping.

## `privacy.notice_acknowledge` (#120)

Schema 1. Envelope: `shift_id` null, `gps` null, `manual_capture` false (`checks_shift=False`). Payload
`{version: str, locale: str (default "es-MX"), optional_purpose_consents: {<purpose>: bool}}` (at most 10
purposes). The handler calls `privacy.notice.acknowledge(user, organization, Acknowledgment(version,
"mobile", consents, locale))`: the receipt is written once per person and version, so a resend with a new
event id, or the same event id again, is `accepted` and changes nothing. `rules_version` and
`catalog_version` are not validated (the phone may send the stored ones or `"none"`). A version that is no
longer current is `rejected` `privacy_notice_outdated` (final); refusing every optional purpose is a valid
receipt. `record.void` of this event is `rejected` `privacy_notice_event_not_voidable`. The phone queues the
acknowledgment as an idempotent event and unblocks locally; the receipt time is the server's.
