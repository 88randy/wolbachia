---
id: 126
status: "Accepted (#228)"
owner: "Codex lead"
---
Database-free API generation (#228) retains its fixed dev-only export environment, throwaway key and disabled .env reads for reproducibility. Schema-only loopback placeholders use PostgreSQL 55432 and Redis 56379, matching the safe local convention; they do not open connections or inherit caller database credentials. Placeholder changes must leave the exported schema and generated client unchanged.
