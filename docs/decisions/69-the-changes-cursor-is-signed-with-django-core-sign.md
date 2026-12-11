---
id: 69
status: "Superseded by 71 (#5): strict cursor only"
owner: "PYROBYTE"
---
The `changes.cursor` is signed with `django.core.signing` and bound to the organization and user. Mid-backlog it is a strict `(created_at, id)` keyset position; caught up it is a watermark 5 s behind the server clock, so rows that commit late are not lost and the phone dedupes review items by id. `has_more` was added to `changes` so the phone knows to pull again
