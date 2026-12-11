---
id: 64
status: "Superseded by 71 (#5)"
owner: "PYROBYTE"
---
Batches of one device are serialized with a PostgreSQL advisory transaction lock, not a `Device` row lock: a final upload already holds the `DeviceSession` lock, so locking the `Device` row after it would go against the global lock order (User, Device, DeviceSession), and a row lock would block the `last_seen_at` update that authentication does on every request
