# Motorcycle change during a shift (#389, part 3)

Home tile "Cambiar moto" opens a five-step draft (the last one only for a breakdown):
reason, new motorcycle, both odometers, the new motorcycle's safety check, breakdown report.
The backend contract is `shift.motorcycle_change` schema 1 ([docs/sync.md](../../../../docs/sync.md),
decisions 184 and 185). This feature only consumes it.

## Rules

- **Offline-first.** The draft is stored in the `kv` table (`motorcycle_change_draft`, one per
  phone, tied to its shift) and survives restart. Saving enqueues the event with a client UUID in
  one local transaction; nothing waits for the server.
- **Catalogs, not constants.** Reasons come from the downloaded `motorcycle-change-reason`
  catalog (`readCatalogSnapshot().changeReasons`); "other" is the item with `is_other`. Only the
  code `breakdown` is named in code, because the contract ties the incident to it.
- **Validation with the last snapshot.** `domain.ts` blocks: no reason, other without a note,
  same motorcycle, blocked motorcycle, final odometer below where the current use started (the
  server refuses it and review cannot waive it), incomplete checklist. A replacement odometer
  below the last known reading only warns (the server reviews it as `odometer_decreased`).
  Every disabled control states its reason.
- **Checklist.** Same items, notes and severe rule as `shift.open` (`checklistIssue`). No photos:
  the schema has no `photo_refs`.
- **Breakdown.** The existing incident form (`useM12`, `IncidentForm`) is embedded. Saving calls
  `IncidentService.saveWith`: the `incident.report` (with `resource_ref {kind: motorcycle, id}` of
  the OLD motorcycle) and the change are inserted in the same transaction, report first, then
  the change after the report's own guards. They travel in the same sync batch but each keeps
  its own result; the change never depends on the report. The courier may choose "Ahora no".
- **Attribution.** `ShiftSnapshot.currentMotorcycle` / `currentStartKm` come from the latest
  non-rejected local change (part of the shift gate facts and its guard). Header, fuel
  (`create-fuel.ts`) and `lastOdometer` use them, so a rejected change returns the phone to the old
  motorcycle. The server attributes close and fuel by `device_time`; the phone sends no motorcycle
  with them.
- **Sync order.** `shift.motorcycle_change` waits for the opening receipt and `shift.close` waits
  for earlier unsettled changes (`attachments/evidence-eligibility.ts`).
- **Results.** `outcomeView` maps the status and the server code through the existing
  `sync.result.*` keys. The API returns `code` + `params` only.

## Known limits

- P33 history does not list changes (`UNSCOPED_TYPES` untouched); the inbox lists them as
  "Cambios de moto" when in review or rejected.
- The safety check has no photo step; an item with `requires_photo` is answered without one.
- Native camera, TalkBack and device runs are UNRUN (no phone is used by this PR).

## Criterion to test

| Criterion                                              | Test (`test/motorcycle-change*.test.ts`)                                                   |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Other needs a note; same motorcycle; odometer decrease | "a complete draft passes..."                                                               |
| Payload equals the backend serializer                  | "the event payload is exactly..."                                                          |
| Reasons and ids from the snapshot                      | "the downloaded snapshot supplies..."                                                      |
| Offline enqueue, client UUID, no duplicate             | "a change is saved offline..."                                                             |
| Restart mid-draft                                      | "a draft survives a restart..."                                                            |
| Breakdown sends both events atomically                 | "a breakdown stores the change and the report..." and the two atomicity tests              |
| Each event has its own result                          | "each event keeps its own result", "a rejected change...", "the report may be rejected..." |
| Attribution after the change                           | "after the change the shift, fuel baseline..."                                             |
| Results to i18n                                        | `motorcycle-change-ui.test.ts`                                                             |
