---
id: 189
status: "Issue-defined behavior"
owner: "Owner / backend-dev"
---
Fuel capture (#438) uses the same paired `field_event.sync` center authority as shift open, both before and under the motorcycle lock. Scope loss returns `motorcycle_unknown` without a fuel effect; unassigned motorcycles require explicit all-center authority. Authorized review uses the retained historical scope.
