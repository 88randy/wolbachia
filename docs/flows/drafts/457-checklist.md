# Proposed addition to #457 (not published)

Proposed comment for #457 (larval screens and reporting follow-ups). #457 already holds the W42 larval screens, the Annex VI legal edition and the reporting read models; the flows map ties two screens and two new flows to them. Gap IDs link to the flow file with the evidence.

- [ ] LAB-06-G2 (Annex VI part): once the Annex VI format is verified, W38 offers its preview and download for a shipment. No backend renders it today (`backend/lab/shipments/README.md:7-9`). The W38 create and void actions go to the new lab screens issue. [LAB-06](../lab-06-uieb-shipment.md)
- [ ] DSH-04-G5, DSH-01-G3: W56 laboratory figures move off the legacy `/analytics/comparison/` and link to their counts. [DSH-04](../dsh-04-comparison.md)
- [ ] LAB-10-G1, LAB-10-G2: W42 larval studies (capture, list, void) and the module and metric-adoption setting, using the existing `/larval-*` and `POST /larval-module/` endpoints, which have no web caller. [LAB-10](../lab-10-larval-studies.md)
- [ ] LAB-10-G3: the owner decides who voids a larval survey; today only the admin holds `larval_survey.void`, so a wrong capture needs the admin. [LAB-10](../lab-10-larval-studies.md)
- [ ] LAB-10-G4: ICP, IRP and Breteau stay unavailable (`protocol_not_verified`) until a verified formula source is adopted; the demo has no bands. [LAB-10](../lab-10-larval-studies.md)
- [ ] LAB-10-G5 (only if the owner wants it): the design's EA-2 verification tab; the backend models EA-1 only. [LAB-10](../lab-10-larval-studies.md)
- [ ] LAB-10-G6: larval surveys feed a dashboard. [LAB-10](../lab-10-larval-studies.md)
- [ ] POR-02-G1: W71 report downloads in the portal, reusing the PDF renderer and the portal suppression mask (after the owner chooses reports, format and who may download). [POR-02](../por-02-portal-downloads.md)
- [ ] POR-02-G2: the portal links to the API access documentation (`docs/institution-api.md`); the "View documentation" button has no target. [POR-02](../por-02-portal-downloads.md)
- [ ] POR-02-G4 (only if the owner wants it): log of public portal downloads, as the design footer promises. [POR-02](../por-02-portal-downloads.md)
