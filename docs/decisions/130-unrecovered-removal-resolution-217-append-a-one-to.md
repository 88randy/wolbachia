---
id: 130
status: "Accepted (#217, lead-approved implementation decision)"
owner: "Lead / Codex"
---
Unrecovered removal resolution (#217): append a one-to-one immutable RemovalResolution fact, recovered_later or written_off with the existing normalized reason minimum, author and timestamp. Permission removal.resolve is seeded once to admin/supervisor; foreign org/paired scope is 404 before locking and is rechecked under Organization. Explicit expected_state permits only current unrecovered; stale, recovered, voided or resolved is 409. Source FieldEvent NOWAIT NO KEY UPDATE precedes Organization NOWAIT NO KEY UPDATE, matching inherited generic void; append and deferred constraint checks share bounded retryable 429 rollback. Resolution becomes an OP16 dependent blocking source void. Original recovery/evidence/incident marker and inactive archived reason provenance remain immutable; history adds the resolution. Exclude only that source from has_unresolved_removal; no implemented closure/incident writer or courier projection is invented. Schema-only migration 0004 reuses reversible insert-only SQL guards; no backfill.
