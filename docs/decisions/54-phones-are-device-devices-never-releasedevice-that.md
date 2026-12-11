---
id: 54
status: "Accepted (#4)"
owner: "PYROBYTE"
---
Phones are `Device` (`/devices/`), never `release_device` (that is the release equipment). A device registers itself at first login with its install-time UUID; an administrator revokes it with `POST /devices/{id}/revoke/`. Sessions and devices are revoked, never deleted
