import { StatusBadge } from "../components/kit/StatusBadge";
import type { Incident } from "./incidents-query";

/** The incident's state from the shared registry; an open incident past stage 0 is "escalated". */
export function incidentState(incident: Incident) {
  if (incident.state === "closed" || incident.state === "voided") return incident.state;
  return incident.stage > 0 ? "escalated" : "open";
}

export function IncidentStatus({ incident }: { incident: Incident }) {
  return <StatusBadge domain="incident" state={incidentState(incident)} />;
}
