---
id: 102
status: "Accepted (#110, lead decisions supplied by owner)"
owner: "Owner / lead"
---
B-13 #110 change feed: CourierChange is authored, organization/courier scoped and insert-only, including a database UPDATE/DELETE guard and unique sequence. append_courier_change requires the current transaction courier lock before max+1 allocation. Every writer retains it through commit; access revocation appends remove.
