---
id: 67
status: "Accepted (#5); values [ASSUMPTION], tune with the field test (#13)"
owner: "PYROBYTE"
---
Sync limits are env settings, not rule parameters: `SYNC_MAX_BODY_BYTES` 1 MB (`413` by `Content-Length` before the body is read), `SYNC_MAX_EVENTS` 200 (`413`), `SYNC_MAX_EVENT_PAYLOAD_BYTES` 16 KB (`event_payload_too_large`), `THROTTLE_FIELD_SYNC_RATE` 60/min per device. A malformed event envelope refuses the whole batch (`400`), while payload problems (including NUL characters and nesting deeper than 32 levels, which the database cannot store) only reject that event
