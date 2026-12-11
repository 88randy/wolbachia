---
id: 175
status: ""
owner: ""
---
Courier track phone retention (#370 PR2), owner decision: the phone keeps only 30 days of its own track so it does not fill storage; the server keeps every `TrackSegment`. After 30 days the phone deletes `track_point` rows whose `track.segment` has a final answer (`sent`, `in_review`, `rejected`) and compacts those outbox payloads to `{started_at, positions: [], compacted: true}`. The outbox envelope trigger allows exactly that one change on a final `track.segment`; every other envelope update still aborts, and a final event is never resent, so idempotency is unchanged. Unsent points and pending events are never pruned or compacted.
