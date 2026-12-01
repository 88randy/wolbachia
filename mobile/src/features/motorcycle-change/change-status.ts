import type { MessageKey } from "@wolbachia/i18n";
import type { OutboxEvent } from "../../outbox/outbox-event.ts";
import { problemMessageKey } from "../../sync/inbox-model.ts";

export type OutcomeKind = "change" | "incident";
export interface OutcomeView {
  readonly tone: "info" | "success" | "warning" | "danger";
  readonly messageKey: MessageKey;
  /** The server's own code, translated by the existing result handling; null when it has none. */
  readonly detailKey: MessageKey | null;
}

/**
 * One event's outcome in plain words. The change and the breakdown report are separate events, so
 * each gets its own view and one never borrows the other's result (decision 185).
 */
export function outcomeView(event: OutboxEvent, kind: OutcomeKind): OutcomeView {
  const detail = event.result === null ? null : problemMessageKey(toProblem(event));
  if (event.status === "rejected")
    return {
      tone: "danger",
      messageKey:
        kind === "change" ? "motoChange.status.rejected" : "motoChange.status.rejectedIncident",
      detailKey: detail,
    };
  if (event.status === "in_review")
    return { tone: "warning", messageKey: "motoChange.status.inReview", detailKey: detail };
  if (event.status === "sent")
    return { tone: "success", messageKey: "motoChange.status.received", detailKey: null };
  return { tone: "info", messageKey: "motoChange.status.phone", detailKey: null };
}
function toProblem(event: OutboxEvent) {
  return {
    id: event.envelope.id,
    type: event.envelope.type,
    status: event.status,
    deviceTime: event.envelope.device_time,
    attempts: event.attempts,
    lastError: event.lastError,
    result: event.result,
  };
}
