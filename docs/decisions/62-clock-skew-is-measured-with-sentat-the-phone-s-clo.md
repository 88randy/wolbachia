---
id: 62
status: "Accepted (#5); value [PENDING client]"
owner: "PYROBYTE / Client"
---
Clock skew is measured with `sent_at` (the phone's clock at send time) against the server clock at receipt, never `device_time` against `server_received_at` (that would flag every offline event). If the absolute skew is over `clock_skew_review_seconds` every event of the batch is `in_review` (`clock_skew`); so is an event dated after `sent_at` + threshold. Never rejected for skew alone. No threshold configured: nothing is flagged, the skew is stored and a warning is logged
