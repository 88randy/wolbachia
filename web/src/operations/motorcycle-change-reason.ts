import type { MessageKey } from "@wolbachia/i18n";

const REASONS: Record<string, MessageKey> = {
  breakdown: "reviews.changeReason.breakdown",
  flat_tire: "reviews.changeReason.flatTire",
  other: "reviews.changeReason.other",
};

/** The seeded `motorcycle-change-reason` codes; anything else reads as unrecognized, never raw. */
export function changeReasonKey(code: string): MessageKey {
  return REASONS[code] ?? "reviews.changeReason.unknown";
}
