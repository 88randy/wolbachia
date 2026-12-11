---
id: 74
status: "Accepted (#5)"
owner: "PYROBYTE"
---
Narrows "raw payload kept when rejected": the payload of a rejected event is stored as received except when it is too large, too deep (over 32 levels) or not storable (lone surrogate, non-finite number): then a marker `{"_not_stored": <result code naming the reason>, "size_bytes": n}` is stored, so rejected junk cannot fill the table. Such payloads reject only their event (`invalid_payload` / `event_payload_too_large`), never the batch. A per-device daily rejection quota with alerting is a follow-up issue
