import { statusLabelKey } from "@wolbachia/i18n";
import type { MessageKey } from "@wolbachia/i18n";
import type { Incident } from "./incidents-query";

/** The incident's registry state: an open incident past stage 0 is "escalated". */
export function incidentState(incident: Pick<Incident, "state" | "stage">) {
  if (incident.state === "closed" || incident.state === "voided") return incident.state;
  return incident.stage > 0 ? "escalated" : "open";
}

/** Label of a state filter option or thread state: "all" is not a state, the rest come from the registry. */
export function incidentStateKey(value: string): MessageKey {
  return value === "all" ? "incidents.state.all" : statusLabelKey("incident", value);
}
