/** `DROP` + `CREATE` of one draft table's delete guard: only a draft without an event may go. */
function allowUnsentDelete(trigger: string, table: string, message: string): readonly string[] {
  return [
    `DROP TRIGGER ${trigger}`,
    `CREATE TRIGGER ${trigger} BEFORE DELETE ON ${table}
      WHEN OLD.event_id IS NOT NULL BEGIN SELECT RAISE(ABORT,'${message}'); END`,
  ];
}

/**
 * Additive schema27: the courier may discard a draft that never became a record (it has no
 * event, so nothing was captured or can be sent). A draft with an event stays retained, exactly
 * as before. The shift opening keeps its absolute `shift_open_no_delete`: it is shift evidence.
 */
export const DISCARDABLE_DRAFTS_SCHEMA = [
  ...allowUnsentDelete(
    "lifecycle_draft_no_delete",
    "lifecycle_draft",
    "lifecycle draft is retained",
  ),
  ...allowUnsentDelete(
    "supply_receipt_retained",
    "supply_receipt_draft",
    "receipt evidence is retained",
  ),
  ...allowUnsentDelete("fuel_retained", "fuel_draft", "fuel evidence is retained"),
  ...allowUnsentDelete("incident_retained", "incident_draft", "incident capture is retained"),
  ...allowUnsentDelete("release_retained", "release_draft", "release evidence is retained"),
  ...allowUnsentDelete("sample_retained", "sample_draft", "sample evidence is retained"),
] as const;
