---
id: 127
status: "Accepted (#212, lead implementation decision)"
owner: "Lead / Codex"
---
Task completion publication (#212): assignments v3 adds is_completed to task rows only. Retain scheduling's point/action/organization-local due-date completion and immutable explicit ownership; the capture's author may differ from the receiving owner. Publish accepted place/check and accepted void in the operational savepoint under Organization serialization and all existing sorted courier try-locks. Restrict each task upsert to its current owner within the captured active paired field.bootstrap recipients; never combine grants or add later locks. Pending accepted capture precedes FieldEvent insert and explicitly completes; void uses the original source date and remaining active effects. In_review and replay publish nothing. Source status/evidence and historical feed rows remain immutable; content hashes include completion. Schema boundary invalidates old cursors and requires bootstrap projection replacement. No tables, task types, event codes or external I/O.
