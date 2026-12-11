---
id: 128
status: "Accepted (#222, lead direction)"
owner: "Owner / lead"
---
#222 session-data cleanup recovery: one deduplicated AuthController clear attempt owns the pending-data gate; only successful cleanup for the same session/origin/status may release it. Failure or a stale completion keeps authentication and unlock grants fenced and publishes an inline retry notice. Boot reuses that cleanup path, and an optional beforeSync preflight runs inside the existing serialized SyncEngine loop before credential/network gates, including offline/no-session attempts. Retry clears local projections only; it never replays login or captured writes, creates no parallel queue, and leaves final-upload receipt/session-end ordering unchanged. P1 reuses its primary action for cleanup retry without requiring connectivity or credentials.
