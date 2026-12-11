---
id: 192
status: "Checklist-defined protection and required disclosure integration"
owner: "Owner / backend-dev"
---
W57 scientific exports (#121 checklist) exclude ineffective sources and voided readings/counts by default. Explicit `include_voided` adds a `voided` column, retains applied-source requirements and never bypasses actor-based independent-QA blindness. Exported numeric counts receive durable existing `result` disclosure receipts, so adding recount authority later cannot make an exposed operator blind again. Candidate selection and external RFC decryption happen before SQL locks; finalization pins the current actor/Organization, reselects only candidate IDs under current scope/blind/void rules, rechecks live transfer grants and personnel identity/fingerprint, then records exactly the delivered numeric disclosures and export receipt atomically. It never performs KMS I/O under these locks or adds newly eligible rows while materializing.
