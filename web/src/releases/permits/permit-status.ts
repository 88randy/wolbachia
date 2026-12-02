import type { MessageKey } from "@wolbachia/i18n";
import { STATUS_REGISTRY } from "@wolbachia/i18n";
import type { StatusTone } from "@wolbachia/i18n";

export type PermitStatus = "valid" | "suspended" | "expired" | "unavailable";

interface Blocker {
  reason: string;
}

/** The status is read from the server's `blocked_by`; the browser never recomputes validity. */
export function permitStatus(blockedBy: readonly Blocker[]): PermitStatus {
  const reasons = new Set(blockedBy.map((blocker) => blocker.reason));
  if (reasons.has("permit_suspended")) return "suspended";
  if (reasons.has("permit_unavailable")) return "unavailable";
  if (reasons.has("permit_expired")) return "expired";
  return "valid";
}

/** Any status but `valid` stops releases; the zone is then drawn with a dashed outline. */
export function isBlocked(status: PermitStatus): boolean {
  return status !== "valid";
}

/** Tone of a permit status, from the shared registry (map outlines use the same tone). */
export function permitTone(status: PermitStatus): StatusTone {
  return STATUS_REGISTRY.permit[status].tone;
}

const BLOCKER_KEYS: Record<string, MessageKey> = {
  permit_suspended: "permits.blocker.permitSuspended",
  permit_expired: "permits.blocker.permitExpired",
  permit_unavailable: "permits.blocker.permitUnavailable",
  release_device_inactive: "permits.blocker.deviceInactive",
};

/** Backend blocker reason to its catalog text; an unknown reason gets the generic text. */
export function blockerKey(reason: string): MessageKey {
  return BLOCKER_KEYS[reason] ?? "permits.blocker.other";
}
