import type { Route } from "../../navigation/routes.ts";

export type DraftKind =
  | "shiftOpen"
  | "ovitrap"
  | "lifecycle"
  | "supplyReceipt"
  | "fuel"
  | "incident"
  | "release"
  | "sample";

/** Why a draft cannot be discarded from the list: the opening is shift evidence, a chained release has no other continuation. */
export type KeepReason = "shift" | "chain";

export interface UnfinishedDraft {
  readonly kind: DraftKind;
  /** The draft's own event UUID (never sent: the draft never became a record). */
  readonly id: string;
  /** `device_time` of the draft; the shift opening keeps none. */
  readonly startedAt: string | null;
  /** The human code or place the draft has, if any. */
  readonly label: string | null;
  /** The existing screen that resumes this draft. */
  readonly resume: Route;
  /** Null when the draft may be discarded. */
  readonly keepReason: KeepReason | null;
  /** Extra line for the discard confirmation: a scanned sample label may already be on a bottle. */
  readonly hasLabelWarning: boolean;
}

/** Pending work of any kind, counted apart: only the drafts can be resolved by the courier here. */
export interface PendingWork {
  readonly events: number;
  readonly files: number;
  readonly drafts: number;
}

export const hasPendingWork = (work: PendingWork): boolean =>
  work.events + work.files + work.drafts > 0;
