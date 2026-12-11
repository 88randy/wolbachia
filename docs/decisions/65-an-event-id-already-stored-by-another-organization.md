---
id: 65
status: "Accepted (#5)"
owner: "PYROBYTE"
---
An event id already stored by another organization, device or user is `event_id_conflict`: nothing is stored and nothing else is revealed. The same id from the same owner returns the stored result, with a warning in the log when the payload hash differs. `record.void` is generic over `FieldEvent` and only the author voids; an event of another organization looks like a missing one (`void_target_not_found`)
