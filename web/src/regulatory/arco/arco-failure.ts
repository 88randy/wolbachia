import { ApiError } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";

export interface ArcoFailure {
  key: MessageKey;
  params: Record<string, string | number>;
}

const KEYS: Readonly<Record<string, MessageKey>> = {
  holiday_calendar_missing: "regulatory.arco.calendarMissing",
  arco_transition_not_forward: "regulatory.arco.errorNotForward",
  arco_request_closed: "regulatory.arco.errorClosed",
  arco_extension_used: "regulatory.arco.errorExtensionUsed",
  arco_extension_stage_not_active: "regulatory.arco.errorStageNotActive",
  arco_deadline_passed: "regulatory.arco.errorDeadlinePassed",
};

/** A 409 of the ARCO commands, as a client message plus its technical params (never server text). */
export function arcoFailure(error: unknown): ArcoFailure | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const blocker = error.envelope?.blocked_by?.[0];
  const key = KEYS[blocker?.reason ?? ""] ?? KEYS[error.code];
  if (key === undefined) return undefined;
  return { key, params: technicalParams(blocker?.params) };
}

function technicalParams(
  source: Readonly<Record<string, number | string | null>> | undefined,
): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(source ?? {}))
    if (value !== null) params[name] = value;
  return params;
}
