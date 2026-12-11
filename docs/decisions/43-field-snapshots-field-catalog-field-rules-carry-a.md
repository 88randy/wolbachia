---
id: 43
status: "Accepted (2026-11-03, #3)"
owner: "PYROBYTE"
---
Field snapshots (`/field/catalog/`, `/field/rules/`) carry a content-hash `version` used as `ETag`; `304` on `If-None-Match`, checked after authentication and permissions. The rules snapshot omits future versions and exposes `next_change_at`. The hash is a consistency token; values at a past instant are resolved from the version history (#5 builds that lookup)
