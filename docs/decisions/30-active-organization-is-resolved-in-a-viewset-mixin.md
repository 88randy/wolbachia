---
id: 30
status: "Accepted (2026-11-03)"
owner: "PYROBYTE"
---
Active organization is resolved in a viewset mixin (`initial()`) from the user's membership and `X-Organization`, not in middleware, so token auth (#4) and Channels (#19) reuse `resolve_active_membership`. `/me/` is exempt from the multi-membership `400`
