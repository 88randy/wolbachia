import { ApiError } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { tableErrorKey } from "../../data-table/table-error";
/** `day` and `time` are the organization's wall clock; an empty day means today there. */
export const EMPTY_CAPTURE = { day: "", time: "", temperature_c: "", humidity_pct: "" };
export type CaptureValues = typeof EMPTY_CAPTURE;
/** API field → form field: the instant the API checks is the day and time the person chose. */
const FORM_FIELD: Readonly<Record<string, keyof CaptureValues>> = {
  device_time: "time",
  temperature_c: "temperature_c",
  humidity_pct: "humidity_pct",
};
export type CaptureErrors = Partial<Record<keyof CaptureValues, MessageKey>>;
export interface CaptureState {
  busy: boolean;
  message: MessageKey | null;
  uncertain: boolean;
  errors: CaptureErrors;
}
export const INITIAL_CAPTURE: CaptureState = {
  busy: false,
  message: null,
  uncertain: false,
  errors: {},
};
function captureErrors(error: unknown): CaptureErrors {
  if (!(error instanceof ApiError)) return {};
  const errors: CaptureErrors = {};
  for (const key of Object.keys(error.envelope?.fields ?? {})) {
    const field = FORM_FIELD[key];
    if (field) errors[field] = "conditions.state.invalid";
  }
  return errors;
}
export function captureFailure(error: unknown): CaptureState {
  const uncertain = !(error instanceof ApiError) || error.status >= 500;
  const notArrived = error instanceof ApiError && error.code === "condition_lot_not_arrived";
  return {
    busy: false,
    uncertain,
    message: uncertain
      ? "conditions.state.uncertain"
      : notArrived
        ? "conditions.state.notArrived"
        : tableErrorKey(error),
    errors: captureErrors(error),
  };
}
export function interruptedCapture(previous: CaptureState): CaptureState {
  return previous.busy
    ? { ...INITIAL_CAPTURE, uncertain: true, message: "conditions.state.review" }
    : previous;
}
