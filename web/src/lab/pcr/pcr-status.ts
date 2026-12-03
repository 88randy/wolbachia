import { statusLabelKey } from "@wolbachia/i18n";
import type { MessageKey } from "@wolbachia/i18n";
import type { PcrStatus } from "./pcr-api";

/** The flow in order (the stepper); `voided` is shown apart. */
export const FLOW: readonly PcrStatus[] = [
  "preparing",
  "ready_to_ship",
  "shipped",
  "received_by_lab",
  "results_received",
  "closed",
];

export type NextAction = "ready" | "ship" | "receive" | "results" | "close";

/** The one primary action of each status (none once closed or voided). */
export const NEXT_ACTION: Partial<Record<PcrStatus, NextAction>> = {
  preparing: "ready",
  ready_to_ship: "ship",
  shipped: "receive",
  received_by_lab: "results",
  results_received: "close",
};

export function statusKey(status: PcrStatus): MessageKey {
  return statusLabelKey("pcrBatch", status);
}

export function targetKey(target: string): MessageKey {
  return `pcr.target.${target}` as MessageKey;
}

export function outcomeKey(outcome: string): MessageKey {
  return `pcr.outcome.${outcome}` as MessageKey;
}
