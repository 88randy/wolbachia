import type { MessageKey } from "@wolbachia/i18n";
import { writeErrorKey } from "../../outbox/write-error-key.ts";
import { CommunityError } from "./domain.ts";
import type { CommunityErrorCode } from "./domain.ts";

const ERROR_KEYS: Readonly<Record<CommunityErrorCode, MessageKey>> = {
  type_required: "mobile.community.errorType",
  zone_required: "mobile.community.errorZone",
  attendance_invalid: "mobile.community.errorAttendance",
  other_required: "mobile.community.errorOther",
  text_long: "mobile.community.errorTextLong",
  incident_unavailable: "mobile.community.errorIncident",
  options_unavailable: "courier.flow.community.needsSignal",
  scope: "mobile.community.errorScope",
};

/** A refused local save keeps the form; the message says what to fix, never that it was delivered. */
export function communityErrorKey(error: unknown): MessageKey {
  return error instanceof CommunityError ? ERROR_KEYS[error.code] : writeErrorKey(error);
}
