---
id: 129
status: "Accepted (#224, delegated lead defaults)"
owner: "Owner / lead"
---
Server table capabilities (#224): opt-in DRF search and strict public ordering allowlists run after organization/parent authorization and before paging. Resolve ties by id; preserve existing defaults, catalog Other-last and complete active non-Other reorder semantics, historical void visibility and snapshot payloads/ETags. Parameter effective_from maps only to the current immutable projection. Device username search uses same-organization historical memberships. Geography histories have separate revision/version/author/time/retired query serializers, never identity/geometry filters. No model, mutation, permission or dependency change.
