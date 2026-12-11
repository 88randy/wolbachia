---
id: 55
status: "Accepted (#4)"
owner: "PYROBYTE"
---
A login locks the User row (before Device) and checks the account is still active with the authenticated password hash; `reset_password` takes the same lock and withdraws pending final uploads, so a password change cannot be followed by a session opened with the old password
