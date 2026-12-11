---
id: 78
status: "Accepted (#28)"
owner: "PYROBYTE"
---
Web areas declare `requiredPermissions`: a list means "at least one of these codes", `[]` means every member (Home), `"pending"` means the issue that builds the area has not defined its code yet, so every member sees it; a test lists the pending areas and each issue removes its own. `can(me, permission)` and `useCan()` look only at permission codes, never at profile names. Scope (`centers`, `quadrants`) is not checked in the web until the backend defines whether an empty list means "whole organization" or "nothing" [PENDING backend]; the server enforces it on every request
