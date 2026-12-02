import type { FieldEventEnvelope } from "../../outbox/outbox-event.ts";

/** Longest note the server accepts (`NOTE_MAX_LENGTH`); the phone trims to the same bound. */
export const REPLY_NOTE_MAX = 500;

export type ReplyIssue = "empty" | "tooLong";

export function replyIssue(note: string): ReplyIssue | null {
  const trimmed = note.trim();
  if (trimmed === "") return "empty";
  return trimmed.length > REPLY_NOTE_MAX ? "tooLong" : null;
}

/**
 * The answer to a supervisor's observation of a closed shift. The event id is generated once per
 * draft (idempotent replay on the server), and the shift is closed, so `shift_id` names it.
 */
export function replyEvent(input: {
  readonly id: string;
  readonly shiftId: string;
  readonly decisionId: string;
  readonly note: string;
  readonly deviceTime: string;
  readonly rulesVersion: string;
}): FieldEventEnvelope {
  return {
    id: input.id,
    type: "shift.observation_reply",
    schema_version: 1,
    device_time: input.deviceTime,
    shift_id: input.shiftId,
    gps: null,
    manual_capture: false,
    voids_event_id: null,
    rules_version: input.rulesVersion,
    catalog_version: "",
    payload: { decision_id: input.decisionId, note: input.note.trim() },
  };
}
