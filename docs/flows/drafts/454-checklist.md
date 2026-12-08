# Proposed addition to #454 (not published)

Proposed comment for #454 (label lifecycle). The flows map found label gaps that sit inside the #454 objective ("every item has one label tied to a record"); the to-label queue, applied state and reprint reason themselves are already its scope (INV-05-G4). Gap IDs link to the flow file with the evidence.

- [ ] INV-05-G2, INV-06-G2: a W19 lot label (`wbf:1:lot:<uuid>`) resolves in the W12 scan as it already does in W13 (`web/src/scan/scanned-code.ts:4-6`). Blocks "dispatch by scan" in #431. [INV-05](../inv-05-labels.md), [INV-06](../inv-06-transfer-dispatch.md)
- [ ] INV-05-G1: W19 prints through the server PDF endpoints so every print leaves a `LabelPrintReceipt`, and the warehouse role gets `lot.label`. [INV-05](../inv-05-labels.md)
- [ ] FLD-04-G2, FLD-06-G1: ovitrap labels appear in the to-label queue, so a pool of free printed OVT labels exists for P13/P15 typed codes. [FLD-04](../fld-04-place-ovitrap.md), [FLD-06](../fld-06-replace-ovitrap.md)
- [ ] FLD-11-G2: Wolbachia sample labels printed from the server and scanned on P20, instead of a typed free-text code. [FLD-11](../fld-11-sample-collect.md)
- [ ] REL-05-G4: W47 prints release-device labels (`GET /release-devices/{id}/labels/`); decide who holds `release_device.label` besides the admin. [REL-05](../rel-05-release-devices.md)
