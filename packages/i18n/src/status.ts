/**
 * The one status vocabulary of web and mobile: (domain, state) -> tone + label key.
 * The icon follows the tone (success, warning, critical, info, neutral), so a state never
 * shows by color alone and the same tone always has the same icon on every screen.
 */
import type { MessageKey } from "./locales/es-MX/index.ts";

export type StatusTone = "success" | "warning" | "critical" | "info" | "neutral";

export interface StatusPresentation {
  readonly tone: StatusTone;
  readonly labelKey: MessageKey;
}

export const STATUS_REGISTRY = {
  shift: {
    open: { tone: "info", labelKey: "shift.status.open" },
    closed: { tone: "neutral", labelKey: "shift.status.closed" },
    pending: { tone: "warning", labelKey: "shift.status.pending" },
    approved: { tone: "success", labelKey: "shift.status.approved" },
    observed: { tone: "critical", labelKey: "shift.status.observed" },
    outdated: { tone: "warning", labelKey: "shift.status.outdated" },
  },
  shiftCourier: {
    awaiting_courier: { tone: "warning", labelKey: "shift.courierState.awaiting" },
    reply_received: { tone: "info", labelKey: "shift.courierState.replied" },
  },
  incident: {
    open: { tone: "info", labelKey: "incidents.state.open" },
    escalated: { tone: "critical", labelKey: "incidents.workspace.escalated" },
    closed: { tone: "success", labelKey: "incidents.state.closed" },
    voided: { tone: "neutral", labelKey: "incidents.state.voided" },
  },
  incidentSeverity: {
    low: { tone: "neutral", labelKey: "incidents.severity.low" },
    medium: { tone: "warning", labelKey: "incidents.severity.medium" },
    high: { tone: "warning", labelKey: "incidents.severity.high" },
    critical: { tone: "critical", labelKey: "incidents.severity.critical" },
  },
} as const satisfies Record<string, Record<string, StatusPresentation>>;

export type StatusDomain = keyof typeof STATUS_REGISTRY;
export type StatusOf<D extends StatusDomain> = keyof (typeof STATUS_REGISTRY)[D];

/** Presentation of a state; an unknown state (a newer server) falls back to a neutral pill. */
export function statusOf(domain: StatusDomain, state: string): StatusPresentation | undefined {
  const table: Readonly<Record<string, StatusPresentation>> = STATUS_REGISTRY[domain];
  return table[state];
}
