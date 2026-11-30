import type { MessageKey } from "@wolbachia/i18n";
import type { AssignedTask } from "../features/day/types.ts";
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
  inProgress: { tone: "info", icon: "refresh", key: "mobile.map.statusInProgress" },
  done: { tone: "neutral", icon: "check", key: "mobile.map.statusDone" },
  sent: { tone: "success", icon: "cloudOk", key: "mobile.map.statusSent" },
  inReview: { tone: "warning", icon: "search", key: "mobile.map.statusInReview" },
  rejected: { tone: "critical", icon: "ban", key: "mobile.map.statusRejected" },
  unknown: { tone: "neutral", icon: "clock", key: "mobile.day.unknownStatus" },
};

/** "Recoger" is removing the ovitrap; collecting its egg paddle belongs to check (#385). */
export const MAP_ACTIONS: Readonly<
  Record<AssignedTask["action"], { readonly icon: IconName; readonly key: MessageKey }>
> = {
  place: { icon: "location", key: "mobile.map.actionPlace" },
  check: { icon: "search", key: "mobile.map.actionCheck" },
  remove: { icon: "ban", key: "mobile.map.actionRemove" },
  release: { icon: "cloudUp", key: "mobile.map.actionRelease" },
  replace: { icon: "refresh", key: "mobile.map.actionReplace" },
  relocate: { icon: "move", key: "mobile.map.actionRelocate" },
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
