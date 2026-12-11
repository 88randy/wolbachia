---
id: 202
status: ""
owner: ""
---
Notice outcome follow-ups (#413): R1 now means a row exists only when ONE evaluation.read grant covers the contexts of every policy version that any retained route or intent of the cause ever pinned, not only the latest route, because `route_revision` and `has_intent` summarize that whole history (conservative, like the `superseded` rule; no new column). `GET /users/{id}/evaluation-notices/` answers `400 unsupported_filter` for any query parameter other than `page` and `page_size`, `ordering` included. Expired-certificate notices stay out of this projection: W51 shows only the HR notice after three low results, and a certificate is a training fact under `training.read`, not `evaluation.read`; a future screen that needs them adds them to the same projection with the same rule. A subject with 50+ completions keeps the same query count for the list, the correction frame and `completion_state_sequence` (one pass, no per-row query).
