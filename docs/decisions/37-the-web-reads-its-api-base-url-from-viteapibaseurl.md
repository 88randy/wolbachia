---
id: 37
status: "Accepted (#26); same-origin vs cross-origin still open (ADR 0001, point 2)"
owner: "PYROBYTE"
---
The web reads its API base URL from `VITE_API_BASE_URL`, required, validated at startup, no default in code. It is baked into the bundle at build time, so it never holds a secret; same-origin `/api/v1` is the default deployment
