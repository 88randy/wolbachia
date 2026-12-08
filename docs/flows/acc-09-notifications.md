# ACC-09: notifications: panel and preferences (W5), phone inbox (P28)

- **Roles:** every member with `notification.read` (all office profiles except government; couriers on the phone). Producers are in [adm-07-notification-producers.md](adm-07-notification-producers.md).
- **Goal:** each person sees their own notices (unread first, grouped by type, linked to the object), marks them read, and chooses per type whether they want them in the app and by email; critical notices cannot be switched off. The courier gets the same notices on the phone (P28) through bootstrap and sync.
- **Priority:** P2.
- **Status:** PARCIAL. The inbox, cursor paging, filters, read / read-all, preferences and the phone delivery are COMPLETO-RECORRIDO (N1–N14, P1–P7, M1–M5) with Vitest 15/15, node 12/12 and pytest 86/86, and the `system` in-app switch really suppresses a field notice (M2–M4). But incident and training notices never reach any inbox (SUP-07-G1, ACC-09-G1), so their two preference rows switch nothing, and the email switch for non-critical types is stored but nothing sends it (ACC-09-G2).

## Diagram

```mermaid
sequenceDiagram
  participant P as Producers (ADM-07)
  participant API as /api/v1
  actor O as Office user (bell + W5 /notifications)
  actor C as Courier phone (P28 inbox)
  P->>API: Notification rows (field.*, shift.*, relocation.*, permit.suspended, device.not_uploading)
  Note over P,API: incident.* and training.* stop at *NoticeIntent rows (never a Notification)
  O->>API: GET /notifications/?page_size&kind&unread&cursor (every 30 s while visible)
  API-->>O: results (unread first) + unread_total + next cursor
  O->>API: POST /notifications/{id}/read/ | POST /notifications/read-all/
  O->>API: GET / PATCH /me/notification-preferences/ (critical in-app + email locked on)
  C->>API: GET /field/bootstrap/ (notifications bundle), POST /field/sync/ (changes "notifications")
  C->>C: P28 list; shift.observed opens the reply screen (FLD-17); others open a read-only detail
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | shell bell / panel | unread badge, latest rows (`notifications/use-notification-bell.ts`, `NotificationPanel.tsx`) | `GET /notifications/` polled every 30 s while visible (`notification-query.ts:17,30-45`) | `unread_total`, rows unread first | 2 | COMPLETO-RECORRIDO (N1–N9) + Vitest `w-08.test.tsx` "panel announces real unread total…" |
| 2 | W5 `/notifications` | inbox table grouped by read state and kind (`W5Page.tsx`, `NotificationTable.tsx:13-14`), cursor "load more", kind / unread filters | `GET /notifications/?kind&unread&page_size&cursor` | server cursor pages, no overlap | 3 | COMPLETO-RECORRIDO (N10–N11) |
| 3 | W5 / panel | open the object (`notification-destination.ts`) | — | links for incident, motorcycle, review item (W30 peek), shift; none for relocation, permit, device (G3) | record | PARCIAL (G3) + Vitest "unknown or foreign references share an unavailable destination…" |
| 4 | W5 / panel | mark one read, mark all read (`use-notification-command.ts:55-58`) | `POST /notifications/{id}/read/`, `POST /notifications/read-all/` (empty body) | `read_at` set; idempotent | — | COMPLETO-RECORRIDO (N12–N14) + Vitest "read rollback preserves the badge…" |
| 5 | W5 preferences | per kind: in-app / email (`NotificationPreferences.tsx`, `use-notification-command.ts:49`) | `GET`, `PATCH /me/notification-preferences/` | new `PreferenceVersion`; critical locked on | — | COMPLETO-RECORRIDO (P1–P6) + Vitest "preferences enforce required channels…" |
| 6 | (server) | `system` in-app off | field-event producer skips the member (`backend/notifications/field_events.py:284-301`) | no notice; on again → notice | — | COMPLETO-RECORRIDO (M2–M4) |
| 7 | phone P28 | notices downloaded with bootstrap / sync (`mobile/src/features/notifications/use-notices.ts`, `projection-state.ts`) | `GET /field/bootstrap/` (`notifications` bundle), `POST /field/sync/` (`changes` kind `notifications`) | list newest first; known codes get a closed message, unknown ones a fallback (`notice-codes.ts:15-38`) | detail / reply | COMPLETO-RECORRIDO for the server side (M1, M4, M5); node `notices-444.test.ts` 8/8, `inbox-model.test.ts` 4/4; rendering NO VERIFICADO (S24) |
| 8 | phone P28 | open a notice | — | `shift.observed` → reply screen (FLD-17); others → read-only detail; never marks it read (G5) | — | COMPLETO-AUTO (node) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07/08)

Scripts outside git: `scratchpad/replay/a6/notif.py`, `notif2.py` (logs `notif.log`, `notif2-off.log`, `notif2-on.log`).

- **N1–N9 (inbox per profile, first 100 rows):** supervisor 178 unread (`field.event_rejected` 61, `field.event_in_review` 37, `field.critical_event` 1, `permit.suspended` 1 in the first page); supervisor-2 179 unread, same mix; coordinator 17 (`incident.created` 5, `incident.closed` 3 — seed rows, `field.critical_event` 7, `permit.suspended` 1, `notification.system` 1); entomologist, warehouse and promoter 1 (`notification.system`); regulatory 2 (`permit.suspended`, `notification.system`); admin 13 (`relocation.pending` 2, `permit.suspended` 1, seed incident rows 8, …); government → 403 `permission_denied`. Rows carry `id, kind, code, params, created_at, read_at, object_ref{kind, id, code, available, is_voided}`; unread first confirmed.
- **N10:** cursor paging with `page_size=2` → two pages, no overlap.
- **N11:** `kind=system&unread=true` → 50 rows (default page); `kind=critical` → 7; `kind=nope`, `unread=maybe`, unknown `foo=1`, `page_size=101` → 400 `validation_error`.
- **N12–N14:** supervisor-2 marks one `field.event_in_review` read → 204, again → 204, unread 179 → 178; unknown id → 404; `read-all` with a body → 400.
- **P1:** wbf courier preferences: `critical` in-app+email (both required), `incident`, `training`, `system` in-app on, email off.
- **P2–P4:** turning `critical` email off → 400 `validation_error` (`required_channel`); duplicate kind → 400; unknown kind → 400.
- **P5:** `incident` and `training` email on → 200 (stored; nothing will send them, G2). **P6:** `system` in-app off → 200.
- **M1:** wbf courier phone login; bootstrap keys include `notifications` (empty).
- **M2:** with `system` in-app off, the phone syncs an `ovitrap.check` with an empty payload → `rejected invalid_payload`; after 12 s neither the web inbox nor the phone bootstrap has a notice.
- **M3–M4:** `system` in-app on again, same rejected event → after 12 s web inbox `[field.event_rejected → review_item]`, unread 1; phone bootstrap `notifications` has `field.event_rejected` (`read_at` null).
- **M5:** an empty sync answers `changes` with kind `notifications`. A phone token can also read `GET /notifications/` (200).
- Database counts (read-only ORM, `probe.py`): `Notification` rows exist for `field.*`, `shift.observed/approved/reply_received` (1 each, FLD-17), `relocation.pending` 6 / `decided` 2 (FLD-07), `permit.suspended` 11 (REL-03); `incident.*` only from the seed; `training.*` 0 although PEO-03/PEO-04 produced two training notice intents.

## Lists, states and validations
- Order: unread first, then newest; the cursor fixes the unread rank at the first page so reading never skips rows (`backend/notifications/README.md`). `page_size` 1–100, default 50; strict query (unknown parameters are 400).
- Content is a closed `code + params`; the clients translate it (`notification-labels.ts`, mobile `notice-codes.ts`). References to revoked, foreign or unknown objects are redacted to `available: false`.
- Web states: loading, error with retry, empty, offline blocks read writes (Vitest "inbox state wiring supports loading, retry after failure, empty and offline read blocking").
- Preferences: four kinds `critical`, `incident`, `training`, `system`; `critical` in-app and email cannot be turned off.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Read write fails | badge rolled back, explicit retry, read-all reconciles | Vitest "read rollback preserves the badge…" |
| Reconnect after a failed read | fresh unread total, new rows kept | Vitest "reconnect during a failed read…" |
| Scope lost while a cursor page loads | response dropped, inaccessible rows removed | Vitest "scope loss cancels a delayed cursor response…" |
| Membership or permission removed | 403 / redacted references | `tests/test_notifications.py` |
| Phone offline | notices arrive with the next bootstrap or sync page | `test_shift_observation_444.py::test_courier_phone_session_is_what_delivers_the_notice_to_the_feed` |
| Login while a notice is written | no lost or duplicated row | `tests/test_notification_login_race_424.py` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/notifications/w-08.test.tsx`, `notification-labels.test.ts`, `notification-state.test.ts` | `cd web && npx vitest run src/notifications` | 7/7, 6/6, 2/2 pass |
| Mobile | `test/notices-444.test.ts`, `test/inbox-model.test.ts` | node test runner (brief command) | 8/8, 4/4 pass |
| Backend | `test_notifications.py` (20), `test_notification_sync_49.py` (10), `test_field_event_notifications_49.py` (28), `test_notification_recovery_49.py` (7), `test_notification_login_race_424.py` (3), `test_shift_observation_444.py` (18) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (232/232 run) |

## Gaps found in this flow
- **ACC-09-G1:** incident and training notices never reach any inbox, web or phone. Incident notices stop at `IncidentNoticeIntent` (see **SUP-07-G1**, [sup-07-incidents.md](sup-07-incidents.md)); training notices stop at `TrainingNoticeIntent` with publication status `delivery_unavailable` (`backend/people/notices.py:220-258`; PEO-03-G2, PEO-04-G4). So the `incident` and `training` preference rows in W5 switch nothing. Blocks integral test: yes (escalation, expiry and "third low result" notices). Production: yes. Destination: the same new issue as SUP-07-G1 (delivery bridge from intents to `Notification`).
- **ACC-09-G2:** email for non-critical kinds is stored but never sent. P5 saved `incident` and `training` email on; `publish_notification` "records an inbox fact, never email delivery" (`backend/notifications/services.py:43`) and the only email sender takes `kind="critical"` (`backend/notifications/email_delivery.py:68`). Still as in the 12-01 audit. Blocks: no / no. Destination: backlog, or hide the non-critical email switches until it exists (owner question).
- **ACC-09-G3:** relocation, permit and device notices have no web destination (`web/src/notifications/notification-destination.ts:4-10`), although W31, W44 and W67 exist; the admin's `relocation.pending` and every profile's `permit.suspended` row are not clickable. Blocks: no / no. Destination: backlog.
- **ACC-09-G4:** operation notices ignore the `system` in-app switch: `operations.deliver` publishes without reading preferences (`backend/notifications/operations.py:39-70`), unlike field notices (M2). The module explains it for the owner of a returned shift, but it also applies to `relocation.pending`, `permit.suspended` and `device.not_uploading` sent to other members. Blocks: no / no. Destination: backlog (or owner decision).
- **ACC-09-G5:** the phone never marks a notice read (no mobile call to `/notifications/{id}/read/`; inventory "Mobile literal endpoints"), so a courier's notices stay unread forever and the P28 list has no unread state. Blocks: no / no. Destination: backlog.
- **#431:** P28 rendering, tapping a notice and the reply screen need the S24.

## Data left on `wbflows`
- One `field.event_in_review` notification of demo-supervisor-2 marked read.
- wbf courier `wbf-a6-85812c`: 4 preference versions (`incident` and `training` email on, `system` in-app off then on), two rejected `ovitrap.check` events and one `field.event_rejected` notice (also delivered to the center supervisors under the normal rules).

## Questions for the owner
- Should non-critical email exist (and for which kinds), or should W5 show email only for critical?
- Should a supervisor be able to mute `system` operation notices (relocations, permits, silent phones)?
