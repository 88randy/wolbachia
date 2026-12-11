---
id: 147
status: "Accepted (#292, decided by the orchestrator on behalf of the client under delegated authority); current-head PostgreSQL CI required before merge"
owner: "Lead / Codex"
---
Exact public lot-code movement filtering (#292): reuse the trimmed, nonblank, NUL-free, maximum-50-character code grammar and field-specific errors. Authorize the actual location parent first, then resolve the literal code through the same currently scoped signed ledger legs as the existing lot UUID reference. Unknown, foreign and wholly hidden references remain indistinguishable 404; a readable code at another authorized location may yield an empty requested-location page. Intersect code, UUID and all existing facets before count, ordering and pagination. Preserve signed history at zero current balance and all source/transfer redaction. This read grants no current lot, admission or custody authority. Regenerate additive operation metadata through the official command; no new model, permission, endpoint or dependency.
