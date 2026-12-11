---
id: 80
status: "Accepted (#28)"
owner: "PYROBYTE"
---
A `401` after the user signed in opens a modal re-authentication dialog over the current page (native `<dialog>`, username read-only), so drafts are kept; the failed request is not repeated, the user resubmits it. The web session is a fixed 12 h with no exposed expiry and no keep-alive, so there is no "Stay signed in" banner and no "30 min idle" copy [PENDING backend: `session_expires_at` and an extend endpoint]. A mid-session `403 no_active_membership` forgets the organization and re-runs the guards. Sign-out that cannot reach the server keeps the user signed in and says so
