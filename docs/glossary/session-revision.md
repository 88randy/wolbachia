---
table: "devices-and-sessions"
order: 90
term: "—"
code_name: "session revision"
api: "`currentRevision()`, `web/src/session/session-revision.ts`"
---
Web counter that changes only on an accepted login and a confirmed sign-out. Tells whether a response still belongs to the current session, without clocks or booleans.
