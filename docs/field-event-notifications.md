# Field event notifications (#49)

## Audit before implementation

| Criterion | Exists | Gap implemented by #49 |
| --- | --- | --- |
| Durable recipient inbox | #150 `Notification`, membership/org ownership, coded content | Source/reason identity and generation completion |
| Web cursor and read state | Signed snapshot cursor, `unread` filter, immutable `NotificationRead`, read/read-all | Read-state changes for offline phones |
| Rejected/in-review sources | `create_review_item`, immutable `FieldEvent` and original subject facts | Post-commit producer hook |
| Critical classification | Exact emergency handler, release safety verdict, severe review snapshot, configured incident severity | Convert these facts into notifications |
| Scoped recipients | Captured membership/profile snapshots and paired review subject helpers | Courier, scoped supervisors/coordinators and configured terminal routing |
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
  erase the source. Keep operational effects outside notification generation.
- [x] Serialize sorted recipient courier TRY locks, then Organization NOWAIT
  NO KEY UPDATE, then sorted inbox memberships. Batch membership/profile reads,
  notification inserts, source links and phone publications. Read marking takes
  the same courier lock before the inbox row. Contention rolls back with retryable
  `sync_in_progress`; list readers retain blocking FOR SHARE, never NOWAIT.
- [x] Register notifications producer version 1 and advance root bundle 2 to 3.
  Bootstrap includes current owned inbox content. Every generated/read notification
  appends a sequenced upsert. Delivery reauthorizes current source contexts before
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
| Bounded queries | Generation authority reads stay equal for 2/10 recipients and at most 3; phone snapshot queries stay equal for 2/10 rows and at most 10 |
| Durable recovery and preservation | `test_notification_recovery_49.py`: lost enqueue, 100-row continuation, tenant guards, raw rewrite/delete rejection and populated downgrade refusal |
| Selected email channel | `test_notification_email_49.py`: seven locmem-mail cases covering duplicate tasks, retry outcomes, revoked scope/activity and corrected missing contact |

Final focused execution: **87 passed** across the four new suites, existing inbox
and sync API. The broader regression run passed 214 cases and exposed one exact
sync response-key expectation; that expectation was updated and passed in the final
run. Static verification: Ruff 0.17.3 check/format, mypy (644 files), migration drift
check and changed-file pre-commit passed. SQL for both new migrations was inspected;
notifications migration was reversed/reapplied on the empty disposable database.
Both backend-source client regenerations matched; API-client tests: 19 passed.
Two consolidated high-risk code/adversarial rounds finished without a remaining
concrete finding. These are local results; CI and production SMTP are separate.

## Critical policy and delivery

Exact `emergency.accident`, `release.record` rejected with the existing critical
safety verdict, and severe `shift.open` observations are mandatory safety sources
under OP18. Additional reported incident criticality comes from the actual
organization-owned submitted `IncidentTypeVersion.severity`, never a screen sample,
string suffix or foreign catalog ID. Review and critical reasons remain separate.
Each notification is unique per event, recipient membership and reason.

The courier receives the durable fact; scoped supervisory recipients need current
notification and review/incident authority over the actual source vector. Unresolved
sources are only routed to their courier and explicitly unrestricted supervisors.
Existing incident-type named terminals supply the configured duty-manager route;
no account or contact is fabricated when configuration is absent.

Email uses the existing Django EMAIL_URL transport (IN08 selects SES SMTP/TLS for
production), after commit, with a generic localized alert and the authenticated
WEB_BASE_URL only. No event, location, reason, address or provider response appears
in its body/logs/outcome records. Missing contacts and transport failures retain
coded failed outcomes for periodic retry; revoked recipients are skipped. Successful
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
