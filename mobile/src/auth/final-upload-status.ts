import type { SyncSnapshot } from "../sync/sync-snapshot.ts";

export type FinalUploadState = "sending" | "noSignal" | "retrying";

export interface FinalUploadStatus {
  readonly state: FinalUploadState;
  /** Records still to send (pending or in flight). */
  readonly left: number;
  /** Records the server refused for good: they stay on the phone and the inbox shows them. */
  readonly parked: number;
  readonly lastAttemptAt: string | null;
}

/**
 * What the login screen tells while the ended session still owes its final upload. Derived only
 * from the sync snapshot: the engine already retries on reconnect, on foreground and with bounded
 * backoff, so this never needs a timer of its own.
 */
export function finalUploadStatus(sync: SyncSnapshot): FinalUploadStatus {
  const isWaiting = sync.phase === "waitingRetry" || sync.phase === "blocked";
  const state = !sync.isOnline ? "noSignal" : isWaiting ? "retrying" : "sending";
  return {
    state,
    left: sync.counts.pending + sync.counts.sending,
    parked: sync.counts.error,
    lastAttemptAt: sync.lastAttemptAt,
  };
}
