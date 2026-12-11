---
id: 219
status: "Accepted (#431)"
owner: "PYROBYTE"
---
Reading void from the web (#431, G-PILOT-5): the phone's `record.void` stays author-only (row 65). A supervisor with `reading.void` voids an accepted ovitrap reading with `POST /readings/{id}/void/ {reason_code, reason}`, a separate action on the same lifecycle: the source event gets its void fields, an `OvitrapVoid` records it (its `event` is null because no phone sent a void event) and the same tombstone and task-completion changes reach the author's phone on the next sync. The reading stays on record; totals, W53 and the portal exclude it as they exclude a phone void. A laboratory result or paddle that depends on the reading blocks it with `409 ovitrap_void_blocked`.
