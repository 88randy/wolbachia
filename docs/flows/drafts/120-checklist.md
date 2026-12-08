# Proposed addition to #120 (not published)

Proposed comment for #120 (ARCO, transfer authorization and retention receipts). The flows map confirms that most of the #120 scope is still open, and found privacy gaps on the screens that use it. Note: #120 lists "client screen implementation" as out of scope; the W57, W49 and privacy-notice items below are web or mobile work, so either #120 widens its scope to the screens it lists (W57–W61, W38) or those items are split into a sibling PR under the same issue. Items marked "already in scope" only confirm that the flows map saw the gap. Gap IDs link to the flow file with the evidence.

Privacy notice:
- [ ] ACC-06-G1: web and phone show the current notice and record the acknowledgment (`GET /privacy-notice/`, `POST /privacy-notice/acknowledgments/`, `me.notice`). [ACC-06](../acc-06-privacy-notice.md)
- [ ] ACC-06-G2: an API and a screen (W68 or W61) to publish a notice version per locale; no Django shell. [ACC-06](../acc-06-privacy-notice.md)
- [ ] ACC-06-G3: seed one demo notice version per locale. [ACC-06](../acc-06-privacy-notice.md)

RFC and transfers:
- [ ] REG-01-G1, REG-03-G1: W57 sends `purpose`, so an authorized export carries the RFC. [REG-01](../reg-01-official-exports.md), [REG-03](../reg-03-data-transfers.md)
- [ ] PEO-02-G1, PEO-01-G2 (RFC part): enter and edit the RFC on W48/W49 (`PATCH /users/{id}/`), with the write throttle and duplicate check. [PEO-02](../peo-02-person-record.md)
- [ ] REG-03-G2, LAB-06-G3: decide which profile holds `shipment.rfc_transfer` and add it to the defaults. [REG-03](../reg-03-data-transfers.md), [LAB-06](../lab-06-uieb-shipment.md)
- [ ] REG-03-G3: more purposes or fields than `uieb_shipment`/`rfc`, only if the owner names them. [REG-03](../reg-03-data-transfers.md)

ARCO:
- [ ] REG-02-G1: business-day deadline with an audited Mexican calendar (today 20 calendar days in `backend/privacy/views.py:88-90` and `ArcoDeadline.tsx:7`); already in scope. [REG-02](../reg-02-arco.md)
- [ ] REG-02-G2: fulfilment clock, one justified extension, 10/5/1 reminders as notifications to the owner; already in scope. [REG-02](../reg-02-arco.md)
- [ ] REG-02-G3: append-only ARCO transitions with actor and reason, revision check, 409 on closed requests. [REG-02](../reg-02-arco.md)
- [ ] REG-02-G4: received date in the W58 sheet; refuse a future date. [REG-02](../reg-02-arco.md)

Access log and retention:
- [ ] REG-04-G1: the access log covers ARCO, transfer grants and revokes, API keys, device revokes and center changes, not only `user.*`. [REG-04](../reg-04-access-log.md)
- [ ] REG-04-G2: export of the access log (W60 "filters + export"), or the owner drops it. [REG-04](../reg-04-access-log.md)
- [ ] REG-05-G1: `RetentionRun` receipt per run (today `last_run_at` is always null); already in scope. [REG-05](../reg-05-retention.md)
- [ ] REG-05-G2: minimize precise location after the configured period, including rejected payloads; already in scope (owner confirms the period). [REG-05](../reg-05-retention.md)
- [ ] REG-05-G3: retention policy versions and holds; already in scope. [REG-05](../reg-05-retention.md)
- [ ] REG-05-G5: guard W61 with a retention permission, not `access_log.read`. [REG-05](../reg-05-retention.md)
