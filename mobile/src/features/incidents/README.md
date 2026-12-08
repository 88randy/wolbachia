# M12 incidents and emergency (#141)

P23/P24 are reachable from P3. Reports pin downloaded immutable
`IncidentType.current_version_id`, its evidence minimum, original UUID, shift,
device time and catalog/rule hashes. Search places Other last. Raw text and
unconfirmed private photos persist independently of validation. Save atomically
links the retained draft, existing event outbox and only declared attachment IDs.
Undo removes a draft reference and retains its bytes/journal. Saved observations
cannot be rewritten or deleted.

One serialized local writer and original downloaded profile/scope, shift,
raw-draft and attachment-session SQL predicates arbitrate edits, photo publication
and Save. Camera/file/HTTP work runs outside the writer. Schema19 appends after
unchanged1–18; even no-file drafts prevent another owner activating this database.
The existing SyncEngine owns recovery, upload, Retry and JSON delivery. Declared
photos wait for verified evidence; unrelated pulls continue. Incident JSON waits
for its matching opening receipt even across a future retry. Local closure is
never held by incident transport; the backend accepts original pre-close clocks.

Phone-saved, attachment verification, server-received and in-review are separate.
Neither accepted ingestion nor `publication_state=outboxed` proves supervisor,
email or emergency-service delivery. A persisted accident offers the existing
close-shift flow and retains its source throughout. Missing scope/configuration
remains a real backend review outcome, never a fabricated case.

## Reports need no open shift (owner decision, 2026-12-08)

A report can be started before opening or after closing a shift (a bike that will
not start, a robbery after closing). With an open shift the draft links to it
(`shiftId`); otherwise `shift_id` is null. A draft from an older shift stays
usable and keeps its original shift id; the backend accepts events whose
`device_time` is before that shift closed. `ready` only depends on the create
permission; the only off states are the locked app and a missing permission.
Authority does not need the downloaded day context: `service.ts#authority` uses it when
present (as before) and otherwise falls back to `readSessionIncidentAuthority`
(`authority.ts`), which reads the accepted `session_profile` for the original
issuer/session/user/organization. `incident.create` + `field_event.sync` grant creation,
`incident.read` the feed, `field.upload` + `field_event.sync` photos. Its SQL guard
re-reads that exact profile, so sign-out or another user aborts every write. Backend
scopes a shift-less report to the courier's single explicit center (`own_center_context`).
Backend note: `incident.report` is registered with the default `checks_shift=True`,
but `shifts/guard.py:check_event_shift` lets a null `shift_id` through. Without a
shift the scope cannot be resolved (`incidents/selectors.py:resource_context` raises
`Http404` and `incidents/handlers.py:_source_context` turns it into `EventNeedsReview`
`incident_scope_unavailable`), so such a report lands `in_review` unless a backend
rule assigns the courier's center.

## Contracts (#327)

- `incident.report` and `emergency.accident` v1 use the existing queue. B06 requires
  nonblank description even for an accident. Detail-free capture uses the explicit
  technical marker `emergency.accident`, not invented user testimony. Optional GPS
  preloads only already granted permission and a usable last-known fix, without a
  prompt, tracking, fresh-fix wait or authorization inferred from coordinates.
  Capture snapshots the available fix or null without waiting for that preload;
  a late GPS result never mutates a saved source.
- Own feed: `GET /incidents/mine/` is walked to the end of its cursor pages on
  Refresh and cached privately per owner/session/scope/profile signature. Each item
  carries its comments, the caller's `last_read_revision` and delivery `receipts`.
  Opening a thread with unread comments calls `POST /incidents/{id}/read-cursor/`
  (best effort; offline keeps it unread). HTTP refresh never blocks local Save.
- Replies: `incident.comment` v1 goes through the existing outbox and SyncEngine.
  The UUID is created once per reply in `use-incident-reply.ts` and only replaced
  after the outbox saved it, so a second tap, restart or lost response replays the
  same event; a repeated UUID is a no-op shown as pending/sent, never an error. The
  original `device_time` is kept. Replies show their outbox status
  until the feed returns the comment with that `source_event_id`. A closed case is
  refused locally and by the server (`incident_comment_closed`). No parallel queue.
- Calls: typed `contacts.work_phone` / `contacts.emergency_phone` (E.164) come from
  the downloaded rules snapshot and are kept in their own kv key `call_contacts`
  (`db/call-contacts.ts`), written whenever auth or shift-open rules with a `contacts`
  section are stored. Sign-out and session cleanup never delete it, so the emergency
  call works on the login screen, locked and offline. A login as another organization
  clears it before that organization's rules arrive; a snapshot without `contacts`
  keeps the previous numbers. A failed auth-rules fetch is retried on reconnect and on
  foreground (`AuthController.retryRules`). Old phones fall back to `shift_open_rules`,
  then `auth_rules_snapshot`. Free-text
  `support_contact` is never dialled. Safety policy (`callAvailability`): emergency
  is reachable from the unlocked P24, the local-lock surface and the P32 speed lock;
  the work number needs the unlocked app. Absent/invalid numbers disable the button
  with the reason and keep capture usable. Only the native dialer opens; nothing
  claims a call connected or help was dispatched.
- Receipts: only B-07 delivery rows (`in_app` delivered/read, `email` last attempt)
  are shown, by recipient role. Server receipt of the report and
  `publication_state=outboxed` are not delivery and are labelled separately.

Physical device qualification (force-stop, SQLCipher/files, camera/GPS/dialer,
TalkBack, 130 % text, both MO01 profiles) moved to
[#431](https://github.com/88randy/wolbachia/issues/431).

REST caches are private to original owner/session/scope/profile. A changed source
rejects late publication atomically. Connectivity loss retains the matching cache;
observed scope/permission loss hides it without deleting captured evidence.

## Criterion → test

| Criterion / edge                                                                                     | Owning check                                               |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Offline report, storage rollback, journal reopen, original UUID lost-response retry, truthful review | `m-12.test.ts` report journey                              |
| Other/nonblank description and immutable type version                                                | Report journey                                             |
| Accident with absent detail/GPS, owner isolation, immutable saved capture                            | `m-12.test.ts` accident journey; `incident-domain.test.ts` |
| Photo denial/Undo/enrollment, pending file and revocation during camera/REST                         | `m-12.test.ts` photo and barrier journeys                  |
| Opening retry ordering and unrelated pulls                                                           | `m-12.test.ts` opening regression                          |
| Call present/absent/denied, E.164, locked/moving policy                                              | `incident-domain.test.ts`; `m-12.test.ts` call journey     |
| Own feed cache, read cursor, scope loss; reply once across double tap, restart and lost response     | `m-12.test.ts` #327 journeys                               |
| Thread replies by status and real receipts; locked/moving emergency-only surface                     | `incident-ui.test.ts`                                      |
| Generated client: complete cursor walk, read cursor, stale session                                   | `remote.test.ts`                                           |
| es-MX/en, light/dark, 130% host text, labels/actions/status/safe close                               | `incident-ui.test.ts`                                      |

Node uses ordinary SQLite, private fixture files and scripted HTTP through the real
generated client. These checks do not certify live B06/B07, SQLCipher, Android
force-stop, native camera/GPS/dialer, TalkBack, physical font layout or either MO01
profile. Real API e2e and those native gates remain UNRUN; no phone installation
or deployment is performed.

Existing APIs verified in official documentation:
[React Native Linking](https://reactnative.dev/docs/linking),
[Expo Location SDK58](https://docs.expo.dev/versions/v58.0.0/sdk/location/),
[React Native accessibility](https://reactnative.dev/docs/accessibility).
