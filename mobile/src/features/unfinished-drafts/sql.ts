/**
 * Every draft that never became a record. The sign-out count and the draft list read this one
 * source, so what blocks the sign-out is exactly what the courier can see and resolve.
 * `is_locked`: a draft that must not be discarded (an opening is shift evidence, and a release
 * draft that replaces another one is the only continuation of that chain).
 */
export const UNFINISHED_DRAFTS = `
  SELECT 'shiftOpen' AS kind, draft, 1 AS is_locked FROM shift_open_state WHERE opening_event_id IS NULL
  UNION ALL SELECT 'ovitrap', draft, 0 FROM ovitrap_draft WHERE event_id IS NULL
  UNION ALL SELECT 'lifecycle', draft, 0 FROM lifecycle_draft WHERE event_id IS NULL
  UNION ALL SELECT 'supplyReceipt', draft, 0 FROM supply_receipt_draft WHERE event_id IS NULL
  UNION ALL SELECT 'fuel', draft, 0 FROM fuel_draft WHERE event_id IS NULL
  UNION ALL SELECT 'incident', draft, 0 FROM incident_draft WHERE event_id IS NULL
  UNION ALL SELECT 'release', draft, EXISTS(SELECT 1 FROM release_draft o WHERE o.superseded_by = d.id)
    FROM release_draft d WHERE event_id IS NULL AND superseded_by IS NULL
  UNION ALL SELECT 'sample', draft, 0 FROM sample_draft WHERE event_id IS NULL`;
