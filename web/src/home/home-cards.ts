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
  badge?: { card: string; tone: Tone; labelKey: MessageKey; link: Target };
}

/**
 * The W2 strip (issue 450). The filters are the ones the incident list understands; `escalated`
 * has no list filter yet, so its badge opens the open list.
 */
export const HOME_STAGES: readonly HomeStageConfig[] = [
  {
    card: "incidents_open",
    labelKey: "discovery.card.incidents_open.title",
    unitKey: "hub.home.unitIncidents",
    link: { to: "/incidents", search: { state: "open" } },
    badge: {
      card: "incidents_critical",
      tone: "critical",
      labelKey: "discovery.card.incidents_critical.title",
      link: { to: "/incidents", search: { state: "open", severity: "critical" } },
    },
  },
  {
    card: "incidents_overdue",
    labelKey: "discovery.card.incidents_overdue.title",
    unitKey: "hub.home.unitIncidents",
    link: { to: "/incidents", search: { overdue: "true" } },
    badge: {
      card: "incidents_escalated",
      tone: "warning",
      labelKey: "discovery.card.incidents_escalated.title",
      link: { to: "/incidents", search: { state: "open" } },
    },
  },
  {
    card: "tasks_pending_today",
    labelKey: "discovery.card.tasks_pending_today.title",
    unitKey: "hub.home.unitTasks",
    link: { to: "/dashboards/operations" },
  },
  {
    card: "couriers_in_field",
    labelKey: "discovery.card.couriers_in_field.title",
    unitKey: "hub.home.unitCouriers",
    link: { to: "/operations/shifts", search: { status: "open" } },
  },
];
