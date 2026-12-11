---
id: 76
status: "Accepted (#5)"
owner: "PYROBYTE"
---
`reviews/migrations/0001_initial` was edited in place to add `courier_sequence` (decision 71): the branch is unmerged and the insert-only trigger forbids a backfill. Local or staging databases where the earlier version was applied must be recreated
