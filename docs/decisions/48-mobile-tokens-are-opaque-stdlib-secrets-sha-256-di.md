---
id: 48
status: "Accepted (#4); lifetimes [PENDING client]"
owner: "PYROBYTE"
---
Mobile tokens are opaque (stdlib `secrets` + SHA-256 digests in the DB), not JWT: revocation must apply on the next request, which needs a database check anyway, and no dependency is added. Every issued pair is a `TokenPair` row (a refresh family): reuse of a consumed refresh token revokes the session, except a duplicate inside the 60 s grace window while no later token was used (lost or out-of-order responses)
