---
id: 72
status: "Accepted (#5)"
owner: "PYROBYTE"
---
Shared event ids across couriers or organizations are arbitrated by the primary key and the savepoint, with no per-id locks (hashed buckets were tried and rejected: 16 global buckets would serialize every organization's batches, a cross-tenant denial of service). The batch transaction sets `SET LOCAL lock_timeout` (`SYNC_LOCK_TIMEOUT_MS`, 3 s) right after taking the courier try-lock, and the SQLSTATEs `55P03` (`lock_not_available`: an insert waited too long for another batch's uncommitted row with the same id) and `40P01` (`deadlock_detected`: two batches with the same ids in opposite order) become `429 sync_in_progress` with `Retry-After`, because the cause is another batch in flight and the same batch is safe to retry (ids are idempotent). Any other `OperationalError` is a `500`. The rollback also gives a final upload back
