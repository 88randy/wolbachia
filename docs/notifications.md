# Notification inbox and channel preferences (#150 / W5)

The backend provides durable notification content, append-only user read receipts
and channel preference versions. Every row carries organization identity. Inbox
rows belong to one recipient membership; only its user can list/read them.

## Endpoints

| Method | Path | Permission | Result |
| --- | --- | --- | --- |
| GET | `/api/v1/notifications/` | `notification.read` | Cursor page below |
| POST | `/api/v1/notifications/{id}/read/` | `notification.read` | 204; idempotent first receipt |
| POST | `/api/v1/notifications/read-all/` | `notification.read` | 204; current owner's visible unread rows |
| GET | `/api/v1/me/notification-preferences/` | `notification.read` | Current preferences and policy |
| PATCH | `/api/v1/me/notification-preferences/` | `notification_preference.update` | Atomic partial per-kind updates |

Both permissions require a contributing profile with nonempty explicit paired
scope. Notification context identifiers intersect that same profile's scope.
Government defaults receive neither code. Existing seeded internal profiles receive
codes through the normal additive seed command, respecting earlier revocations.

List filters are `kind=critical|incident|training|system`, `unread=true|false`,
`page_size=1..100` (default 50) and opaque `cursor`. Invalid/unknown filters fail with
400. Pages return `{results,next,previous:null,unread_total}` without a total-page
claim. `unread_total` counts the same visible owner inbox independently of active
list filters. Refresh the first page after a read/read-all mutation.

Results are `{id,kind,code,params,created_at,read_at,object_ref}`. `object_ref` is null
or `{kind,available,id,code,is_voided}` with closed `incident|motorcycle|review_item`
kind. Current source selectors reauthorize the real object; unavailable targets
have null identity/code/void state and empty params. Only a matching authorized
incident/review identifier is exposed in params. Other source identifiers remain
private. No raw user message or web href exists.

The cursor signs user/membership/organization, effective grants and filters. Its
seven-day snapshot orders unread-at-cutoff first, then immutable creation time/UUID
descending. Receipts after cutoff preserve original rank; new arrivals appear on
the next first-page poll. Tampering, expiration or a different scope/session
identity yields 400 `validation_error`, field code `invalid_cursor`.

## Operation notices (#444)

Registered codes (kind `system`, params are UUIDs only, no prose): `shift.observed` and `shift.approved` `{shift_id, decision_id}` to the shift's courier; `shift.reply_received` `{shift_id, decision_id}` to the observing supervisor [ASSUMPTION]; `relocation.pending` `{proposal_id}` to members whose captured grants include `relocation.decide` over the proposal's quadrant; `relocation.decided` `{proposal_id}` to the proposing courier; `permit.suspended` `{permit_id}` to the recipients decision 171 already records; `device.not_uploading` `{device_id}` to members with `device.read`, produced by `notifications.tasks.notify_silent_devices` (beat, every 15 minutes) when `Device.last_seen_at` is older than the rule parameter `device_not_uploading_minutes` [ASSUMPTION: default 1440 = 24 h, 60..10080]; revoked devices and devices without a live session never notify. One notice per (code, source, recipient) through `OperationNotification` (device: per elapsed threshold window), so replays publish nothing. Notices about the recipient's own shift or proposal (`is_owner`) reach them whatever their center/quadrant scope; the others follow the usual scope. The phone feed carries them like field notices (needs a live device session). They ignore the `system` in-app preference [ASSUMPTION]: a returned shift must always arrive.

Export notices (#457): `export.ready` and `export.failed` `{job_id}` go only to the requester of the `ExportJob` (`is_owner`), published once per job when the job reaches `ready` or `failed` (including stale recovery and dispatch failure). `object_ref.kind` is `export_job`; it is `available` only for the requester while they still hold `export.run`, otherwise `available:false` and empty `params`. If the requester no longer holds `export.run` or left the organization when the job ends, no notice is published. A delivery failure is logged and never changes the job outcome.

## Preferences and errors

GET/PATCH return `{preferences:[{kind,in_app,email,required_in_app,required_email}]}`.
PATCH accepts `{preferences:[{kind,in_app?,email?}]}`; omitted kinds/channels retain
current values. Duplicate kinds and unknown fields, including owner/tenant
overrides, fail validation. Critical notifications require both channels; disabling
either yields 400 `validation_error`, field code `required_channel`, without partial
writes. Other kinds default to in-app enabled and email disabled. Identical updates
do not append redundant history.

Read bodies are empty objects. Unknown, foreign and another user's ids all yield
404. Missing grants/empty scopes yield 403. Authentication, CSRF and standard coded
error envelopes remain unchanged.

## Producer boundary

The internal publication service accepts a closed registered code catalog and
typed technical params; there is no API create endpoint. Supported codes are
`incident.created|comment|reassigned|severity_changed|closed|escalated`,
`incident.critical_source|critical_review|severe_fault`,
`training.certification_expired|third_adverse` and `notification.system`.
Field sources additionally register `field.event_rejected`, `field.event_in_review`
(system) and `field.critical_event` (critical). They reuse authorized review references;
raw field-event params and payloads never enter the inbox API. #49 provides their
idempotent generation, recipient routing, critical email and phone sync. Broader
incident/training intents remain separate producers. Delivery outcomes do not imply
the courier has seen an alert or that an offline emergency has reached assistance.
See [the field source audit, locking and channel policy](field-event-notifications.md).

Existing dependencies: [Django signing](https://docs.djangoproject.com/en/5.2/topics/signing/)
and [DRF pagination](https://www.django-rest-framework.org/api-guide/pagination/#cursorpagination).
