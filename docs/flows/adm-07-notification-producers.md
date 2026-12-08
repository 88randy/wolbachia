# ADM-07: notification producers: scheduled jobs (beat) and email

- **Roles:** system (Celery beat + worker); recipients are the members each producer chooses. Read side: [acc-09-notifications.md](acc-09-notifications.md).
- **Goal:** every notice the product promises is produced by a domain event or a scheduled job, lands in the right person's inbox (web and phone), and critical ones are also emailed; scheduled housekeeping (escalation, recoveries, expiries, day closing) runs by itself.
- **Priority:** P2.
- **Status:** PARCIAL. Beat and worker run on `wbflows` (observed 22:02–00:18 UTC): 12 of 13 beat entries fired and 19 of the 22 tasks ran without a lasting error. Field, shift, relocation and permit notices are delivered, and critical alerts are emailed (21 emails on the console backend). Incident and training notices stop at "intent" rows and reach nobody (ADM-07-G1 = SUP-07-G1). Non-critical email does not exist (G2). Critical email needs `User.email`, which W48 never fills (G3).

## Diagram

```mermaid
flowchart LR
  subgraph Domain events
    FE[phone sync: rejected / in_review / critical event] --> GFE[generate_field_event_notifications]
    SH[W29 observe / approve; phone reply] --> OP[operations.deliver]
    RL[relocation proposed / decided] --> OP
    PS[permit suspended W45] --> OP
    IN[incident report / comment / reassign / close / escalate] --> PIN[publish_incident_notices]
    EV[3rd adverse evaluation] --> PTN[publish_training_notice]
  end
  subgraph Beat
    B1[maintain-scoped-incidents * * * * *] --> ESC[escalate + recover_publications]
    B2[maintain-training-notices 300 s] --> EXP[record_expiry + recover]
    B3[notify-silent-devices 900 s] --> OP
    B4[recover-field-notifications 60 s] --> GFE
    B5[recover-critical-notification-email 60 s] --> MAIL
  end
  GFE --> N[(Notification)]
  OP --> N
  GFE -- critical --> MAIL[send_critical_notification_email -> SMTP]
  PIN --> II[(IncidentNoticeIntent)]
  ESC --> II
  PTN --> TI[(TrainingNoticeIntent, delivery_unavailable)]
  EXP --> TI
  II -. no consumer .-x N
  TI -. no consumer .-x N
  N --> W5[W5 / bell] & P28[phone bootstrap + sync]
```

## Beat entries (13, `backend/config/settings/base.py:400-453`)

Counts from `docker logs` of the `wbflows` beat and worker containers, 22:02–00:18 UTC (counted "Sending due task" and "Task … succeeded/raised" lines).

| Entry | Schedule | Task | Sent | Results observed | Status |
|---|---|---|---|---|---|
| maintain-scoped-incidents | `* * * * *` | `incidents.maintain_incidents` | 136 | escalations and publication recovery (SUP-07 E1) | COMPLETO-RECORRIDO |
| maintain-training-notices | 300 s | `people.maintain_training_notices` | 27 | `expiries_observed 1, causes_observed 2` at 00:12:07 (PEO-03 X3) | COMPLETO-RECORRIDO (produces intents only, G1) |
| notify-silent-devices | 900 s | `notifications.notify_silent_devices` | 9 | 0 each time: no device silent > 1440 min with a live session | NO VERIFICADO live; COMPLETO-AUTO |
| recover-field-notifications | 60 s | `notifications.recover_field_notifications` | 136 | 0 most runs; non-zero only right after the seed | COMPLETO-RECORRIDO |
| recover-critical-notification-email | 60 s | `notifications.recover_critical_email` | 136 | 0 (nothing pending) | COMPLETO-RECORRIDO |
| recover-condition-incidents | 60 s | `inventory.recover_condition_incidents` | 136 | 0 | COMPLETO-RECORRIDO (no work) |
| recover-lab-reception-incidents | 60 s | `lab.recover_reception_incidents` | 136 | mostly 0 | COMPLETO-RECORRIDO |
| recover-annotation-exports | 60 s | `lab.recover_annotation_exports` | 136 | 0 | COMPLETO-RECORRIDO (no work) |
| expire-annotation-exports | 3600 s | `lab.expire_annotation_exports` | 2 | 0 | COMPLETO-RECORRIDO (no work) |
| recover-export-jobs | 300 s | `privacy.recover_export_jobs` | 27 | 0 | COMPLETO-RECORRIDO (no work) |
| expire-export-jobs | 3600 s | `privacy.expire_export_jobs` | 2 | 0 | COMPLETO-RECORRIDO (no work) |
| close-lab-local-days | `10 * * * *` | `lab.close_due_lab_days` → `close_organization_days` | 3 | `1` → `0` | COMPLETO-RECORRIDO |
| prune-ended-token-pairs | `30 3 * * *` | `accounts.prune_ended_token_pairs` | 0 | not due in the window | NO VERIFICADO (G6) |

On-demand tasks seen: `generate_field_event_notifications` 462, `send_critical_notification_email` 21 (all `True`), `publish_incident_notices` 25 ok + 31 `IncidentInProgressError` (G5), `publish_training_notice` 5, `send_password_reset_email` 5, `build_egg_annotation_export` 2. Not seen: `recover_incident_notices` (only chained after 100 pending), `run_export_job`, `prune_ended_token_pairs`. Total 22 tasks, as in [inventory.md](inventory.md).

## Notice codes: producer and delivery

Registered codes: `backend/notifications/codes.py:7-31`. "Delivered" = a `Notification` row exists, so W5 and the phone show it. Counts: read-only ORM queries, organization `demo`.

| Code(s) | Producer | Recipients | Delivered | Email | Evidence |
|---|---|---|---|---|---|
| `field.event_rejected`, `field.event_in_review` | review item created → `generate_field_event_notifications` (`notifications/field_events.py`) | own courier + supervisors in scope; `system` in-app switch honored | yes | no | ACC-09 M2–M4 |
| `field.critical_event` | critical source after ingest | supervisors, coordinator, terminal | yes | **yes**, generic alert, retries with backoff | 21 `email_sent` attempts to demo-supervisor, -2, coordinator (7 each) |
| `shift.observed`, `shift.approved`, `shift.reply_received` | `notifications/operations.py:120-133`, called from the W29 decision and the phone reply | courier (owner) / observing supervisor | yes (1 / 1 / 1) | no | FLD-17 V-steps; ORM |
| `relocation.pending`, `relocation.decided` | `notifications/operations.py:145,165`, called from the proposal and the decision | members with `relocation.decide` in scope / proposer | yes (6 / 2) | no | FLD-07; admin inbox N9 |
| `permit.suspended` | `notifications/operations.py:180`, called on suspension | recipients recorded by the suspension (decision 171) | yes (11) | no | REL-03; N1–N9 |
| `device.not_uploading` | beat `notify_silent_devices` (`notifications/operations.py:192-243`) | members with `device.read` (admin only by default) | not observed (0 silent devices) | no | `test_device_not_uploading_is_idempotent_per_window_and_skips_revoked_or_dissociated` |
| `incident.created/comment/reassigned/severity_changed/closed/escalated`, `incident.critical_source/critical_review/severe_fault` | `incidents/notices.py:153-181` (`publish`) and `recover_publications` | — | **no**: 257 `IncidentNoticeIntent` rows, 0 non-seed notifications | no | SUP-07 E3 |
| `training.certification_expired`, `training.third_adverse` | `people/notices.py:220-258` via beat and evaluation commands | holder / notice-policy recipient | **no**: intents with publication `delivery_unavailable`, 0 notifications | no | PEO-03 X3, PEO-04 E7–E8 |
| `notification.system` | none in code (seed only) | — | seed only | no | ORM |

## Email
- Transport: `EMAIL_URL` (django-environ); dev default `consolemail://`, so `wbflows` prints emails to the worker log (`config/settings/base.py:170-172`). Production refuses to start without `EMAIL_URL`, `DEFAULT_FROM_EMAIL` and an `https://` `WEB_BASE_URL` (`config/settings/prod.py:18-24`); the provider is still `[PENDING]` (#18).
- Emails that exist: password reset and admin invitation (ACC-02), critical alert (`notifications/email_delivery.py`, template `notifications/email/critical_alert`, organization's first language, generic text plus a link to the signed-in site). Seen on `wbflows`: 21 critical alerts and 5 reset/invitation sends.
- Critical email: one attempt row per try, exponential backoff, `failed_final` after the configured cap, recovery every 60 s; a recipient without `User.email` records `email_address_missing` and waits until the contact is corrected (`email_delivery.py:88,107`).

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Backend | `test_field_event_notifications_49.py` (28), `test_notification_email_49.py` (16), `test_notification_recovery_49.py` (7), `test_notification_sync_49.py` (10), `test_shift_observation_444.py` (18: operation codes, silent devices), `test_people_notice_followups_413.py` (3), `test_password_reset.py` (50) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (232/232 in one run of 15 files) |
| Live | beat + worker logs on `wbflows`, ORM counts | `docker logs wbflows-beat-1`, `probe.py` | see tables above |

## Gaps found in this flow
- **ADM-07-G1:** incident and training notices are produced but never delivered. Both stop at intent rows (`IncidentNoticeIntent`, `TrainingNoticeIntent` with publication `delivery_unavailable`, `not_published=True`), and no code turns them into `Notification` rows. This is **SUP-07-G1** ([sup-07-incidents.md](sup-07-incidents.md)) plus its training twin (PEO-03-G2, PEO-04-G4). The 12-01 audit said "expiry and 3 low results notices had no producer": the producers now exist, delivery does not. Blocks integral test: yes. Production: yes. Destination: one new issue for both (delivery bridge from intents, with recipients and email policy).
- **ADM-07-G2:** non-critical email is never sent (`notifications/services.py:43`; the only sender filters `kind="critical"`, `email_delivery.py:68`), although W5 stores email preferences for incident, training and system (ACC-09-G2). Unchanged since the 12-01 audit. Blocks: no / no. Destination: backlog or owner decision.
- **ADM-07-G3:** critical email and password reset both read `User.email`, which users created in W48 never get (`accounts/personnel_services.py:240`; ACC-02-G1). A supervisor created in W48 would get `email_address_missing` for every critical alert. On the demo every seeded user has an email, so it does not show here. Blocks integral test: no (seed users). Production: yes. Destination: same issue as ACC-02-G1.
- **ADM-07-G4:** `device.not_uploading` goes only to `device.read` holders, which by default is the admin (`notifications/operations.py:192-211`), not the courier's supervisor. Not observed live (no silent phone). Blocks: no / no. Destination: owner question; backlog.
- **ADM-07-G5:** `publish_incident_notices` has no retry for `IncidentInProgressError` and logs it at ERROR (31 times in 2 h 16 min, `incidents/tasks.py:9-13`). Nothing is lost (`maintain_incidents` re-publishes every minute through `recover_publications`), but monitoring will see a steady error stream. Blocks: no / no. Destination: backlog.
- **ADM-07-G6:** not observed in this window: `prune-ended-token-pairs` (03:30 UTC), `recover_incident_notices` (only after more than 100 pending) and `run_export_job`. Destination: #431 (run the stack overnight, or trigger the tasks, and check their results).
- **Note:** `notification.system` has no producer in code; only the seed writes it.

## Data left on `wbflows`
- None by this flow (it read logs and counts). The notices it cites were produced by ACC-02, ACC-09, PEO-03, PEO-04 and other flows.

## Questions for the owner
- Which notices must also go by email (only critical today), and to whom?
- Should silent-phone notices go to the courier's supervisor instead of (or as well as) the admin?
