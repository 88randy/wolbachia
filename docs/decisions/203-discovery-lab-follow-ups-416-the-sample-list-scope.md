---
id: 203
status: ""
owner: ""
---
Discovery lab follow-ups (#416): the sample list (`scoped_samples`) is now built on `sample_rows`, so list, detail and discovery share the stricter rule: ONE grant covers the sample's retained scope and its actual source context. A bag history requires the acting member (`ValueError` otherwise). `UploadActor.pinned_scope` lets a read capture the scope once; writes never set it, and `publish_history_batch` re-reads it under its lock. Bag history adds `lab.recount` (`count_id`, `request_id`, `role`, `value`) and `lab.adjudication` (`count_id`, `request_id`, selected `value`) from the independent QA owner; they are listed only when the first count is visible to the reader (same blindness predicate as the count), and disclose that count through `publish_history_batch`. Recounts have no void of their own (a correction is a new recount revision), so their "voids" are the existing count voids.
