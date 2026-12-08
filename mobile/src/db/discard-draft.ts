import type { SqlStatement } from "./sql.ts";

/**
 * Drops an unsent draft and the photos reserved for it that no event owns yet, in one
 * transaction. A draft that already has an event (a record) is never touched.
 * `table` is always a literal of a draft repository, never user input.
 */
export function discardUnsentDraft(table: string, eventId: string): readonly SqlStatement[] {
  return [
    {
      sql: "DELETE FROM attachment_file WHERE draft_id=? AND NOT EXISTS(SELECT 1 FROM attachment_event b WHERE b.evidence_id=attachment_file.id)",
      params: [eventId],
    },
    {
      sql: `DELETE FROM ${table} WHERE event_id IS NULL AND json_extract(draft,'$.eventId')=?`,
      params: [eventId],
    },
  ];
}
