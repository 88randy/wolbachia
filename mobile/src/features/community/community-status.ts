import type { MessageKey } from "@wolbachia/i18n";
import type { OutboxEvent } from "../../outbox/outbox-event.ts";

export type CommunityTone = "info" | "success" | "warning" | "danger";

/** Phone-saved, server-received and reviewed are three different outcomes, never merged. */
export function communityStatus(event: OutboxEvent | null): {
  readonly key: MessageKey;
  readonly tone: CommunityTone;
} {
  if (event?.status === "sent") return { key: "mobile.community.statusReceived", tone: "success" };
  if (event?.status === "in_review")
    return { key: "mobile.community.statusReview", tone: "warning" };
  if (event?.status === "rejected")
    return { key: "mobile.community.statusRejected", tone: "danger" };
  if (event?.status === "error") return { key: "mobile.community.statusError", tone: "warning" };
  return { key: "mobile.community.statusSaved", tone: "info" };
}
