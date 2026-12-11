---
id: 199
status: "Accepted (#332, owner decisions 2026-12-03)"
owner: "Owner / Claude"
---
Offline supply metadata (#332): the `supplies` producer advances to version 2 (supplies2) and each bundle line adds `lot_code`, `supply_name`, `unit_version_label`, nullable `expiry_date` and `expiry_state` (`known`, `unknown`, `not_applicable`) from the real Lot, current LotVersion and declared unit version only. `not_applicable` requires an explicitly non-expiring, non-biological supply version; any missing expiry is `unknown` and never a clearance. No stock or remaining quantity is derived from plan quantities. Existing own-courier, organization and whole paired-scope filters are unchanged. The version is part of scope_revision/ETag, so supplies1 cursors are invalid and ETags return a full body; the phone also requires a local `supplies2` readiness marker so rows saved by an older app re-bootstrap atomically. M07 P12 shows code, labels and expiry provenance with explicit missing states; typed lot codes are trimmed and case-folded, and two downloaded lots equal after folding stay ambiguous and unavailable. Root2, history7 and all other producers remain.
