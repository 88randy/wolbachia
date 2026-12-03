import { randomUUID } from "node:crypto";
import type { Schemas } from "@wolbachia/api-client";
const CAPTURE_TIME = "2026-11-01T12:00:00Z";

export function incidentType(): Schemas["IncidentType"] {
  return {
    id: randomUUID(),
    current_version_id: randomUUID(),
    revision: 3,
    code: "work-incident",
    label: "Work incident",
    icon: "warning",
    is_other: false,
    is_active: true,
    severity: "high",
    supervisor: randomUUID(),
    coordinator: null,
    terminal: randomUUID(),
    supervisor_display: null,
    coordinator_display: null,
    terminal_display: null,
    supervisor_sla_seconds: 3600,
    coordinator_sla_seconds: 7200,
    report_evidence_min: 1,
    close_evidence_min: 1,
    blocker_kinds: [],
  };
}

export function ownComment(revision = 2, isMine = false): Schemas["OwnIncidentComment"] {
  return {
    id: randomUUID(),
    revision,
    text: isMine ? "Synthetic courier reply" : "Supervisor follow-up",
    created_at: CAPTURE_TIME,
    device_time: null,
    source_event_id: null,
    author_is_me: isMine,
    author_display: isMine ? "Courier test" : "Supervisor test",
  };
}

export function ownIncident(): Schemas["OwnIncident"] {
  return {
    id: randomUUID(),
    code: "I-000001",
    type_id: randomUUID(),
    description: "Captured incident",
    source_event: randomUUID(),
    device_time: CAPTURE_TIME,
    server_received_at: CAPTURE_TIME,
    created_at: CAPTURE_TIME,
    revision: 2,
    state: "open",
    severity: "high",
    comments: [ownComment()],
    last_read_revision: 0,
    receipts: [],
  };
}
