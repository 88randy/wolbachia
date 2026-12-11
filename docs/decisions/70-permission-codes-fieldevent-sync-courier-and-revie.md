---
id: 70
status: "Accepted (#5)"
owner: "PYROBYTE"
---
Permission codes `field_event.sync` (courier) and `review_item.read` (supervisor, admin) are registered in `organizations/defaults.py`, so new organizations get them and `seed_organization_defaults --apply` brings older ones up to date without re-granting a revoked code. A bearer-only view answers a request without credentials with `401` (`DeviceBearerAuthentication.authenticate_header`)
