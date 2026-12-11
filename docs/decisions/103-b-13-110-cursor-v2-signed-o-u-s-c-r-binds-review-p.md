---
id: 103
status: "Accepted (#110, lead decisions supplied by owner)"
owner: "Owner / lead"
---
B-13 #110 cursor v2: signed o/u/s/c/r binds review position, change position and canonical paired effective grants for field.bootstrap and field_event.sync. Bootstrap/sync capture membership, user/organization activity and active same-organization assigned profiles in ONE SQL statement (ArraySubquery), then reuse that context for validation and delivery. Separate membership/profile queries can invent grants under READ COMMITTED; never acquire the Organization configuration lock after the courier lock. Missing c/r, expiry or changed scope is 400 invalid_cursor before ingest. [ASSUMPTION] No production phone holds v1; recover through bootstrap.
