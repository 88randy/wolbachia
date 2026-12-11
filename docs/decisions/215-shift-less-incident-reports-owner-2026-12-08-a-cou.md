---
id: 215
status: "Accepted (owner, 2026-12-08)"
owner: "Claude"
---
Shift-less incident reports (owner, 2026-12-08): a courier can always send `incident.report` / `emergency.accident`, with or without an open shift. Without shift, explicit scope or resource, the Incident is scoped to the one active center of the courier's own effective grants (membership and profile for `field_event.sync` + `incident.create`, explicit centers only); `all`, none or several centers keep `incident_scope_unavailable` in review. Never a client-sent center, GPS or home center. Shift-linked behavior, paired scope checks and organization isolation are unchanged; no API schema change.
