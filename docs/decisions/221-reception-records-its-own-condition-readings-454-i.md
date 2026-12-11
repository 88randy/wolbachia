---
id: 221
status: "Accepted (#454)"
owner: "PYROBYTE"
---
Reception records its own condition readings (#454, INV-07-G2): `condition_readings[]` in the receive payload are written at the destination in the same transaction before the safety check, so a biological lot without both daily slots is refused with `condition_slot_missing`. It amends the old rule that explicit destination conditions need no stock: `POST /lots/{id}/conditions/` with `location_id` now needs current positive custody there (409 `condition_lot_not_arrived`). The reader needs `condition.create` at the destination in addition to `transfer.receive` (assumption: no role shortcut).
