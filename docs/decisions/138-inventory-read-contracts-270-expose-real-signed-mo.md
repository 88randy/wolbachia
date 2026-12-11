---
id: 138
status: "Accepted (#270, lead-approved read interface)"
owner: "Lead / Codex"
---
Inventory read contracts (#270): expose real signed movement legs with current location.read and lot.read scope before reference filters, count and paging. Minimal form options use the actual create/update action and real immutable placement; no broader role, incident or geography grants. Reuse safe_scope/contains over distinct original raw scopes, then current same-profile SQL Exists, activity and government predicates before owner pagination; malformed/null remains denied. Discovery costs O(distinct scopes), can omit new raw values until refresh, and never replaces writer revalidation. Lot reads include exact pinned supply/protocol/location labels and admission identity without granting current Location geometry, owner, safety or stock. Current blocker facets reuse current safety facts; date expiry bounds use organization-local day starts with explicit inclusive/exclusive semantics. No model, write, ledger, grant, default or scientific policy change.
