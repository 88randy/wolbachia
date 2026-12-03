import type { MessageKey } from "@wolbachia/i18n";

export interface EarlyCaptureFacts {
  /** The task's calendar date (`YYYY-MM-DD`) in the organization's calendar. */
  dueDate: string;
  reason: MessageKey;
  note: string;
}

/** The seeded `early-capture-reason` codes (#391); anything else reads as unrecognized, never raw. */
const REASONS: Record<string, MessageKey> = {
  damaged: "reviews.earlyReason.damaged",
  not_found: "reviews.earlyReason.notFound",
  flooded: "reviews.earlyReason.flooded",
  other: "reviews.earlyReason.other",
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** `capture_before_due` params `{due_date, reason_code}`; the courier note comes from the payload. */
export function earlyCaptureFacts(
  code: string,
  params: unknown,
  payload?: unknown,
): EarlyCaptureFacts | null {
  if (code !== "capture_before_due" || !isRecord(params) || typeof params.due_date !== "string")
    return null;
  const reasonCode = params.reason_code;
  const note = isRecord(payload) ? payload.early_reason_note : undefined;
  return {
    dueDate: params.due_date,
    reason:
      typeof reasonCode === "string"
        ? (REASONS[reasonCode] ?? "reviews.earlyReason.unknown")
        : "reviews.earlyReason.none",
    note: typeof note === "string" ? note : "",
  };
}
