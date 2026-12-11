---
id: 120-arco
title: ARCO business-day deadlines and privacy notice administration
status: Accepted (#120, owner decisions 2026-12-08)
owner: PYROBYTE
issues: [120]
---
ARCO deadlines (#120): `due_on` is 20 business days after `received_on` and the fulfilment deadline 15 business days after the response is communicated, both from `holidays.business_days` (organization calendar, weekends skipped) and only on the server; a year without a calendar refuses the create with `409 holiday_calendar_missing` (`blocked_by[0].params.year`), never a guessed date. `ArcoRequest` gains `responded_on`, `fulfilment_due_on` and status `responded`; the new insert-only `ArcoEvent` (model guard plus trigger) records every transition and extension, with a unique constraint of one extension per request and clock (equal period, justification required, never automatic, refused after the deadline passed [ASSUMPTION]). Status is forward-only (`409 arco_transition_not_forward` with `blocked_by`). Reminders at 10, 5 and 1 business days use the inbox mechanism (`arco.response_due`, `arco.fulfilment_due`, one per request, clock, threshold and recipient; hourly Celery beat, by band so a missed run is recovered).
Holiday calendar (owner decision B): the MX country set is the LFT art. 74 default; an organization revision adds days and can remove them (`removed: true`); an organization outside Mexico starts empty but must save its own revision of a year before a deadline crosses it (fail closed [ASSUMPTION]).
Privacy notice: `privacy_notice.manage` (admin only) publishes insert-only `NoticeVersion` rows (es-MX required, English optional) and lists the history; the bootstrap carries the current notice in the new `privacy_notice` section (producer v1, bootstrap schema 4), delivered by bootstrap only. The demo seed publishes one version whose text states the 20 business-day response period.
