---
id: 63
status: "Accepted (#5)"
owner: "PYROBYTE"
---
A `FieldEvent` is insert-only and its ingest status is final (`accepted`, `rejected`, `in_review`); a supervisor's decision is a new insert-only row in `reviews` (#22), never an edit. Each event runs in its own savepoint and its `INSERT` (primary key = client UUID) arbitrates races; a rejected event is stored in a second step with its raw payload and its `ReviewItem`. Handlers write only inside that savepoint and call no external service
