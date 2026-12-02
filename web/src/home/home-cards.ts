import type { MessageKey } from "@wolbachia/i18n";
import type { Target } from "../area-home/area-def";
import type { Tone } from "../ui/tone";

/** A stage of the W2 strip, read from one card of `GET /home/summary/`. */
export interface HomeStageConfig {
  card: string;
  labelKey: MessageKey;
  unitKey: MessageKey;
  link: Target;
  /** A second card shown as the exception badge of this stage. */
  /** Its pill reads "<n> <short>" ("5 escalados"): never a bare number beside the stage's. */
  badge?: { card: string; tone: Tone; labelKey: MessageKey; shortKey: MessageKey; link: Target };
}

/**
 * The W2 strip (issue 450). The filters are the ones the incident list understands; `escalated`
 * has no list filter yet, so its badge opens the open list.
 */
export const HOME_STAGES: readonly HomeStageConfig[] = [
  {
    card: "incidents_open",
    labelKey: "hub.home.stageOpen",
    unitKey: "hub.home.unitIncidents",
    link: { to: "/incidents", search: { state: "open" } },
    badge: {
      card: "incidents_critical",
      tone: "critical",
      labelKey: "discovery.card.incidents_critical.title",
      shortKey: "hub.home.badgeCritical",
      link: { to: "/incidents", search: { state: "open", severity: "critical" } },
    },
  },
  {
    card: "incidents_overdue",
    labelKey: "hub.home.stageOverdue",
    unitKey: "hub.home.unitIncidents",
    link: { to: "/incidents", search: { overdue: "true" } },
    badge: {
      card: "incidents_escalated",
      tone: "warning",
      labelKey: "discovery.card.incidents_escalated.title",
      shortKey: "hub.home.badgeEscalated",
      link: { to: "/incidents", search: { state: "open" } },
    },
  },
  {
    card: "tasks_pending_today",
    labelKey: "hub.home.stageTasks",
    unitKey: "hub.home.unitTasks",
    link: { to: "/dashboards/operations" },
  },
  {
    card: "couriers_in_field",
    labelKey: "hub.opsHome.live",
    unitKey: "hub.home.unitCouriers",
    link: { to: "/operations/shifts", search: { status: "open" } },
  },
];
