import type { MessageKey } from "@wolbachia/i18n";
import type { AssignedTask } from "../features/day/types.ts";
import { ACTION_KEYS } from "../features/day/presentation.ts";
import type { BadgeTone } from "../ui/Badge.tsx";
import type { IconName } from "../ui/icon-paths.ts";

export type MapTaskStatus =
  "pending" | "inProgress" | "done" | "sent" | "inReview" | "rejected" | "unknown";

interface StatusPresentation {
  readonly tone: BadgeTone;
  readonly icon: IconName;
  readonly key: MessageKey;
}

/** Delivery and review describe captures; they never decide assignment completion or grant capture access. */
export const MAP_STATUSES: Readonly<Record<MapTaskStatus, StatusPresentation>> = {
  pending: { tone: "info", icon: "clock", key: "mobile.map.statusPending" },
  inProgress: { tone: "info", icon: "pencil", key: "mobile.map.statusInProgress" },
  done: { tone: "neutral", icon: "check", key: "mobile.map.statusDone" },
  sent: { tone: "success", icon: "cloudOk", key: "mobile.map.statusSent" },
  inReview: { tone: "warning", icon: "alert", key: "mobile.map.statusInReview" },
  rejected: { tone: "critical", icon: "close", key: "mobile.map.statusRejected" },
  unknown: { tone: "neutral", icon: "help", key: "mobile.day.unknownStatus" },
};

/** "Recoger" is removing the ovitrap; collecting its egg paddle belongs to check (#385). */
export const MAP_ACTIONS: Readonly<
  Record<AssignedTask["action"], { readonly icon: IconName; readonly key: MessageKey }>
> = {
  place: { icon: "location", key: ACTION_KEYS.place },
  check: { icon: "search", key: ACTION_KEYS.check },
  remove: { icon: "ban", key: ACTION_KEYS.remove },
  release: { icon: "door", key: ACTION_KEYS.release },
  replace: { icon: "refresh", key: ACTION_KEYS.replace },
  relocate: { icon: "move", key: ACTION_KEYS.relocate },
};

const DELIVERY_STATUSES: Readonly<Record<string, MapTaskStatus>> = {
  draft: "inProgress",
  pending: "done",
  sending: "done",
  error: "done",
  sent: "sent",
  reviewed: "sent",
  in_review: "inReview",
  observed: "inReview",
  rejected: "rejected",
  voided: "pending",
};

/** Unknown receipts remain unknown; received never implies supervisor acceptance. */
export function mapStatusForDelivery(status: string): MapTaskStatus {
  return DELIVERY_STATUSES[status] ?? "unknown";
}
