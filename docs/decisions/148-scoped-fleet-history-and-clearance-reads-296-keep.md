---
id: 148
status: "Accepted (#296, decided by the orchestrator on behalf of the client under delegated authority); current-head PostgreSQL CI required before merge"
owner: "Lead / Codex"
---
Scoped fleet history and clearance reads (#296): keep the single incident facade and add an optional exact fleet-only motorcycle UUID facet. Require current motorcycle.read and resolve the parent through the existing tenant/effective-center Motorcycle queryset before count, ordering and pagination. Unknown, foreign and denied parents share opaque 404; malformed or blank input returns 400 under fields.motorcycle, and reported mode continues ignoring the unsupported query. Expose only the real nullable immutable clearance id, instant, reviewer User UUID, reason and original public evidence UUIDs under the existing read grant. Keep old is_cleared/cleared_at, every writer/blocker and current exact-fault private-download authority. Advertise include_voided only on the two nested history GET lists, preserving runtime interpretation and write contracts. No new model, endpoint, permission, default grant or dependency; full W21 web remains its own issue.
