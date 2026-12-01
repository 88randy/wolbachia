import type { MessageKey } from "@wolbachia/i18n";
import type { OutboxEvent } from "../../outbox/outbox-event.ts";
import type { HistoryEntry } from "../history/domain.ts";

/** True once the downloaded history carries the office's acceptance of this own capture. */
export function isReviewedByOffice(entries: readonly HistoryEntry[], eventId: string): boolean {
  return entries.some((entry) => entry.id === eventId && entry.status === "reviewed");
}

/** The outbox status only knows delivery; the office's verdict, when downloaded, supersedes it. */
export function doneBodyKey(status: OutboxEvent["status"], isReviewed: boolean): MessageKey {
  if (status === "rejected") return "field.capture.doneRejected";
  if (isReviewed) return "field.capture.doneReviewed";
  if (status === "sent") return "field.capture.doneSent";
  if (status === "in_review") return "field.capture.doneReview";
  return "field.capture.doneSaved";
}
