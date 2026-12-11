---
id: 75
status: "Accepted (#5)"
owner: "PYROBYTE"
---
Time bounds: `sent_at` must be between 2020-01-01 and 2100-01-01 UTC (`400 validation_error`, `out_of_range`); an event's `device_time` outside that range is `invalid_payload` for that event only. `clock_skew_seconds` is a `BigIntegerField` (a skew can exceed 2^31 seconds)
