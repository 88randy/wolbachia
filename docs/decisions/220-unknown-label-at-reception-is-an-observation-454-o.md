---
id: 220
status: "Accepted (#454)"
owner: "PYROBYTE"
---
Unknown label at reception is an observation (#454, owner decision 5, INV-07-G1/INV-08-G2): an `unidentified_extra` scan carries a note, optional photos and optionally `replaced_by_line_id` (the right label scanned in the same receipt). It lives in the receive manifest `observations[]`; it never creates a DiscrepancyLine, never holds credited stock and never blocks later receipts of that lot at that place. Resolutions no longer require an outcome for it (`resolution_outstanding`; migration 0020 relaxes the deferred SQL guard for legacy lines). `identified_extra` and `missing` are unchanged.
