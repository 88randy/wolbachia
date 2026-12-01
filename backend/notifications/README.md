# Notifications (W5, #150)

The notification inbox is organization- and recipient-membership-scoped. Content
is immutable. Reading appends one `NotificationRead`; preference changes append
`PreferenceVersion` rows under a recipient membership lock. Database triggers
reject updates/deletes and cross-organization ownership. There is no public create
or delete endpoint.

All three immutable tables retain enabled `<table>_guard` triggers, matching the
repository's structural guard checks. Migration 0003 renames the original triggers
without changing their function or stored history.

## Field event producers (#49)

Rejected/in-review sources queue generation from ReviewItem creation; exact critical
sources also queue after successful ingest. `field_events.generate` reuses the inbox,
retains event/recipient/reason identity and the complete subject vector, and publishes
owned phone deltas atomically. Missing generation receipts and failed critical emails
are recovered by bounded periodic tasks. Noncritical system in-app preferences apply;
critical channels remain mandatory. Email is generic, uses the existing configured
transport and retains coded outcomes, never source details. See
[the audit and policy](../../docs/field-event-notifications.md).

`services.publish_notification(NotificationDraft(...))` is an internal producer seam.
It accepts only registered message codes and typed UUID/integer parameters. It does
not publish existing incident/training intents. #49 adds field-event source wiring,
deduplication and critical email delivery. Critical in-app/email policy cannot
be disabled; a required email preference does not claim delivery.

Reads require `notification.read`; preference writes require
`notification_preference.update`. Both need a nonempty explicit paired scope.
Rows always belong to the current user and active organization. Safe references use
the real incident, motorcycle and review selectors; revoked, foreign and unknown
targets redact identity, code and void state. Only an authorized target's matching
identifier may appear in params. Unrelated source identifiers never leave the API.
Generation and locked email reauthorization reuse the inbox's usable-grant rule;
a center-only source does not bypass a `none` or empty `selected` quadrant bound.

Cursor pages order unread first, then creation time and UUID descending. A signed
snapshot fixes the unread rank at cutoff, so reading never skips a later page.
Bindings include user, membership, organization, effective grants and filters.
New arrivals appear on the next first-page poll. See
[`docs/notifications.md`](../../docs/notifications.md) for the contract.

Tests: `uv run pytest tests/test_notifications.py tests/test_field_event_notifications_49.py
tests/test_notification_sync_49.py tests/test_notification_email_49.py
tests/test_notification_recovery_49.py tests/test_seed_defaults.py` using
the issue's own PostgreSQL instance. No host port 5432.
