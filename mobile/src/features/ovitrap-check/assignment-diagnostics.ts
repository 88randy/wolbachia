import { RemoteSessionEnded } from "../../auth/session-requests.ts";

/** Why the capture assignment ended up empty. Codes only: no names, codes or ids of people or points. */
export type AssignmentNullReason =
  "no_bundle_meta" | "no_org" | "cleanup_pending" | "publish_stale" | "point_removed";

/** Logged for adb only; never shown to the courier. */
export function warnAssignmentNull(reason: AssignmentNullReason): void {
  console.warn(`[capture-assignment] null reason=${reason}`);
}

/**
 * Screen-open capture recovery failed. A fetch network failure is a TypeError and is expected
 * offline; anything else is logged by error name only (no message: it may carry ids or text).
 */
export function warnCaptureRecovery(error: unknown): void {
  if (error instanceof TypeError || error instanceof RemoteSessionEnded) return;
  console.warn(
    `[capture-recovery] failed error=${error instanceof Error ? error.name : "unknown"}`,
  );
}
