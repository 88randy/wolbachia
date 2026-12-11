---
id: 49
status: "Accepted (#4)"
owner: "PYROBYTE"
---
One `POST /auth/login/`: `device_id` selects mobile tokens, no `device_id` selects the web session. CSRF is enforced explicitly on the web branch (the view has no authenticators) and `GET /auth/csrf/` sets the cookie
