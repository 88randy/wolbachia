/**
 * Additive schema26 (#393): a sent local opening can be superseded by the server's open shift.
 * The archive row keeps the opening's draft and the server shift that replaced it; nothing is
 * deleted or rewritten, and the opening event stays in the outbox. The slot trigger is recreated
 * with one more exception: an opening that has an archive row may yield its slot.
 */
export const SHIFT_SUPERSEDE_SCHEMA = [
  `CREATE TABLE shift_superseded (
    opening_event_id TEXT PRIMARY KEY REFERENCES outbox_event(id),
    draft TEXT NOT NULL,
    server_shift_id TEXT NOT NULL,
    superseded_at TEXT NOT NULL
  )`,
  `CREATE TRIGGER shift_superseded_only_sent BEFORE INSERT ON shift_superseded
    WHEN NOT EXISTS (SELECT 1 FROM outbox_event o WHERE o.id = NEW.opening_event_id
      AND o.type = 'shift.open' AND o.local_status = 'sent'
      AND NOT EXISTS (SELECT 1 FROM outbox_event c WHERE c.type = 'shift.close' AND c.shift_id = o.shift_id))
    BEGIN SELECT RAISE(ABORT, 'only a sent, unclosed opening can be superseded'); END`,
  `CREATE TRIGGER shift_superseded_immutable BEFORE UPDATE ON shift_superseded
    BEGIN SELECT RAISE(ABORT, 'superseded shift evidence never changes'); END`,
  `CREATE TRIGGER shift_superseded_no_delete BEFORE DELETE ON shift_superseded
    BEGIN SELECT RAISE(ABORT, 'superseded shift evidence is never deleted'); END`,
  "DROP TRIGGER shift_open_captured_immutable",
  `CREATE TRIGGER shift_open_captured_immutable BEFORE UPDATE ON shift_open_state
    WHEN OLD.opening_event_id IS NOT NULL AND (
      NEW.opening_event_id IS NOT NULL OR NOT EXISTS
      (SELECT 1 FROM outbox_event o WHERE o.id = OLD.opening_event_id AND (o.local_status = 'rejected'
        OR EXISTS (SELECT 1 FROM shift_superseded s WHERE s.opening_event_id = o.id)
        OR EXISTS (SELECT 1 FROM outbox_event c WHERE c.type = 'shift.close' AND c.shift_id = o.shift_id))))
    BEGIN SELECT RAISE(ABORT, 'a captured shift is immutable unless rejected, closed or superseded'); END`,
] as const;
