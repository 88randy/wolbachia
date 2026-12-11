---
id: 57
status: "Accepted (#4)"
owner: "PYROBYTE"
---
Production requires `DRF_NUM_PROXIES` (no default) and an https `WEB_BASE_URL`: throttles and lockout key on the client address. The TLS proxy must overwrite `X-Forwarded-For` and the app servers must never be reachable directly (#18)
