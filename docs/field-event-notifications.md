# Field event notifications (#49)

## Audit before implementation

| Criterion | Exists | Gap implemented by #49 |
| --- | --- | --- |
| Durable recipient inbox | #150 `Notification`, membership/org ownership, coded content | Source/reason identity and generation completion |
| Web cursor and read state | Signed snapshot cursor, `unread` filter, immutable `NotificationRead`, read/read-all | Read-state changes for offline phones |
| Rejected/in-review sources | `create_review_item`, immutable `FieldEvent` and original subject facts | Post-commit producer hook |
| Critical classification | Exact emergency handler, release safety verdict, severe review snapshot, configured incident severity | Convert these facts into notifications |
| Scoped recipients | Captured membership/profile snapshots and paired review subject helpers | Courier and scoped supervisors; coordinator for critical reasons only; configured terminal routing |
| Phone delivery | CourierChange commit-ordered sequence and versioned bundle registry | `notifications` producer and current-owner filtering before paging |
| Channels | OP18/MO06/IN08 select durable in-app plus critical supervisory email; #150 preferences | Generic SMTP dispatch, immutable outcomes and recovery |

Preserve the existing public inbox contract (`kind=critical|incident|training|system`,
`unread=true|false`); the issue's proposed replacement kinds and `is_read` are not
new parallel APIs. Rejection and review codes belong to `system`; critical codes
belong to `critical`. Existing reference redaction remains authoritative.

## Design and implementation plan

- [x] Reuse the inbox. Add immutable event/recipient/reason identities, completion
  receipts, full subject contexts and coded mail outcomes with tenant guards.
- [x] Queue generation only after the source transaction commits. Recover missing
  completion receipts in bounded keyset pages every minute; broker loss cannot
  erase the source. A persisted deployment cutoff excludes older events from
  both generation and recovery. Its reversible metadata migration leaves source
  history untouched; missing cutoff metadata fails closed. Keep operational effects
  outside notification generation.
- [x] Serialize sorted recipient courier TRY locks, then Organization NOWAIT
  NO KEY UPDATE, then sorted inbox memberships. Batch membership/profile reads,
  notification inserts, source links and phone publications. Read marking takes
  the same courier lock before the inbox row. Contention rolls back with retryable
  `sync_in_progress`; list readers retain blocking FOR SHARE, never NOWAIT.
- [x] Register notifications producer version 2 and advance root bundle 2 to 3.
  Bootstrap includes unread owned inbox content plus the last 30 days documented
  in `sync.md`. Only field-event notifications for recipients with a phone publish
  creation/read upserts. Delivery reauthorizes current source contexts before
  LIMIT and projects current read state and redacted references in batches.
- [x] Verify PostgreSQL generation, scope, paging, old cursors, query budgets and
  both concurrency winner orders; run static checks, regenerate the client twice,
  and obtain the high-risk code/adversarial review.

## Acceptance evidence

| Criterion | PostgreSQL evidence |
| --- | --- |
| Review creation, commit/rollback and idempotent replay | `test_field_event_notifications_49.py`: hook, status/replay and reason identity cases |
| Critical types and configured fallback | Same suite: exact type, owned incident configuration, release verdict, severe snapshot and dual-role author fallback |
| Organization, center, quadrant and complete-vector isolation | Same suite plus `test_notification_sync_49.py`: recipient exclusion, second-context revocation, own sanitized rejection and filtering before cursor LIMIT |
| Read state and stable cursor paging | `test_notifications.py` and `test_notification_sync_49.py`: snapshot ranks, repeat reads and old-cursor read-state delta |
| Concurrency | `test_generation_and_read_marking_serialize_both_winner_orders`: real transactions/advisory locks and deterministic barriers |
| Bounded queries | Generation authority reads stay equal for 2/10 recipients and at most 3; phone snapshot queries stay equal for 2/10 rows and at most 10. `test_phone_notification_queries_with_visible_review_references_remain_bounded` uses 1/10 actual emergency ReviewItems in different quadrants: 9/9 total queries and 2/2 subject lookups |
| Durable recovery and preservation | `test_notification_recovery_49.py`: lost enqueue, 100-row continuation, tenant guards, raw rewrite/delete rejection and populated downgrade refusal |
| Inbox eligibility before generation and email | `test_supervisor_without_usable_inbox_scope_gets_no_notice_or_email` and `test_critical_mail_rechecks_recipient_before_sending`: a center-only source cannot bypass a denied/empty quadrant dimension, including revocation after real generation |
| Selected email channel and bounded retry | `test_notification_email_49.py`: duplicate tasks, backoff, final failure, revoked scope/activity and corrected missing contact |
| Web field-event copy | `notification-labels.test.ts`: all three field codes in es-MX and en |

The PR records the current round's test counts and static verification. Local
locmem-mail checks do not establish production SMTP delivery.

## Login race (#424)

`start_device_session` takes the courier try-lock (after the User row, never waiting: a
busy lock is `429 sync_in_progress`) that generation holds while it looks for an active
phone session. The two orders are therefore the only outcomes: login first (the notice is
published as a phone change) or generation first (login is refused and retried, and its
first bootstrap reads the committed notice). An active session means `revoked_at` null,
`end_basis` empty and `dissociated_at` null, the same definition as session revocation.
Evidence: `test_notification_login_race_424.py`.

## Critical policy and delivery

Exact `emergency.accident`, `release.record` rejected with the existing critical
safety verdict, and severe `shift.open` observations are mandatory safety sources
under OP18. Additional reported incident criticality comes from the actual
organization-owned submitted `IncidentTypeVersion.severity`, never a screen sample,
string suffix or foreign catalog ID. Review and critical reasons remain separate.
Each notification is unique per event, recipient membership and reason.

Decision 184 explicitly accepts MO06 for this channel under delegated authority.
`notifications.field_events.generate` owns canonical critical notices. The
`incident.critical_source` and `incident.critical_review` intents retained by
`incidents/notices.py` are provenance, not another delivery source; B-07 must not
publish duplicate notices for them.

The courier receives the durable fact; scoped supervisory recipients need current
notification and review/incident authority over the actual source vector. Unresolved
sources are only routed to their courier and explicitly unrestricted supervisors.
Every recipient first needs a usable notification grant under the inbox's shared
rule: neither dimension may be `none` or an empty `selected` bound. This also applies
when the source has no quadrant. Email rechecks that same rule under its existing
delivery lock, so revoking either dimension after generation skips dispatch.
Coordinators receive the critical reason only, including when the same event also
has a rejected or in-review reason. So does the incident-type terminal (OP18
critical-only backup) unless it also holds the supervisor role (#424).
Existing incident-type named terminals supply the configured duty-manager route;
no account or contact is fabricated when configuration is absent.

Email uses the existing Django EMAIL_URL transport (IN08 selects SES SMTP/TLS for
production), after commit, with a generic localized alert and the authenticated
WEB_BASE_URL only. No event, location, reason, address or provider response appears
in its body/logs/outcome records. Per-locale Django templates follow decision 53.
The recipient User model has no language field, so email uses the organization's
first language (`en` prefix selects English; otherwise es-MX).
Transport failure retry waits from the last attempt's `created_at`: the base
(`NOTIFICATION_EMAIL_RETRY_BASE_SECONDS`, default 60) doubles after each failure up to
`NOTIFICATION_EMAIL_RETRY_MAX_SECONDS` (default 1800), with at most
`NOTIFICATION_EMAIL_MAX_ATTEMPTS` attempts (default 6, about 31 minutes of retries) and
terminal `failed_final` (#424: three attempts in about three minutes ended a five-minute
SMTP outage as `failed_final`). A missing address records one coded outcome and stays
paused until the contact is corrected; the next recovery tick retries it at once, still
within the attempt cap. [DEFAULT, owner may change] Contact-correction policy after
`failed_final`: the outcome is immutable (nothing is deleted or reopened), so correcting
the address does not resend a past alert; the in-app notice stays and a manual resend is
out of scope until the owner asks for it. Revoked recipients are skipped. Successful and final
outcomes suppress normal duplicate task delivery. SMTP cannot prove exactly-once
delivery across a worker crash after provider acceptance: retries use a stable
Message-ID and may repeat the generic email in that ambiguity window.

Operator prerequisites remain those of IN08: verified sender/domain, production
SMTP credentials, tracking disabled, running worker/beat and a configured roster.
No phone/web screen or push/SMS transport is implemented here. Older bundle cursors
use existing `invalid_cursor` bootstrap recovery; pending phone evidence is retained
by that existing contract. An old cursor from the new schema receives late commits
and read receipts through the recipient sequence.

Official references: [Django on_commit](https://docs.djangoproject.com/en/5.2/topics/db/transactions/#performing-actions-after-commit),
[Celery retry](https://docs.celeryq.dev/en/v5.6.0/userguide/tasks.html#retrying),
[PostgreSQL constraint validation](https://www.postgresql.org/docs/18/sql-altertable.html).
