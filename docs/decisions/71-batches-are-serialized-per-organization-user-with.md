---
id: 71
status: "Accepted (#5)"
owner: "PYROBYTE"
---
Batches are serialized per (organization, user) with a *try* advisory transaction lock; a second batch of the same courier gets `429 sync_in_progress` with `Retry-After` instead of waiting (no worker or connection pile-up). The pull of `changes` runs inside the same locked transaction, so the cursor is a position in a per-courier counter (`ReviewItem.courier_sequence`, `max + 1` assigned under that lock, unique per (organization, courier)), never a timestamp: the time watermark of decision 69 is removed and no assumption about clocks is needed. Every writer of a courier's review items must take the lock and assign the sequence through `create_review_item`. A counter row was not added: it would need the same lock, so it adds a table and no safety. The cursor expires after `SYNC_CURSOR_MAX_AGE_SECONDS` (30 days) to force a clean resync after a long inactivity. The advisory locks are not row locks: the global order User, Device, DeviceSession is untouched (the try never waits)
