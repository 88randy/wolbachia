---
id: 124
status: "Accepted (#213, owner instruction)"
owner: "Owner / Codex"
---
Local Compose defaults (#213): publish PostgreSQL on 127.0.0.1:55432 and Redis on 127.0.0.1:56379 from both Compose entry points. Host 5432 remains reserved for another project. POSTGRES_PORT and REDIS_PORT still override the host ports; isolated workers choose free ports and unique wolbachia-<issue> projects. Container service ports remain 5432/6379. Host-side example URLs match the safe defaults; CI service ports are unchanged.
