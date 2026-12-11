---
id: 218
status: "Accepted (#431)"
owner: "PYROBYTE"
---
A closed quadrant stays closed until someone reopens it explicitly (#431, SUP-09-G1): publishing a quadrant version carries the live closure to the new version (a `QuadrantClosure` marked `inherited_from`) and a new sampling point does not touch the epoch, so the phone feed keeps `is_closed true` and captures stay refused. `POST /quadrants/{id}/reopen/ {expected_revision, reason}` (`quadrant.close`) appends a `QuadrantClosureVoid` with author, time and reason; the closure row stays. One epoch may be closed, reopened and closed again, so `QuadrantClosure.quadrant_version` is a plain foreign key and only live closures (no void) count. The coordinator default holds `quadrant.close`, `removal.resolve` and `schedule.manage`, scoped like the supervisor.
