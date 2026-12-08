# Proposed addition to #18 (not published)

Proposed comment for #18 (deploy to DigitalOcean). The flows map found three settings that no environment has yet and that production needs. They are deploy configuration, so they fit the #18 runbook and `.env.example`. Gap IDs link to the flow file with the evidence.

- [ ] PEO-02-G2: KMS keys, IAM identity and region for RFC encryption; without them every RFC write and reveal answers 503 `rfc_key_unavailable`. [PEO-02](../peo-02-person-record.md)
- [ ] ADM-06-G3: SMTP settings and the Celery worker for the first admin's email invitation (and password reset); walk the invitation once on staging. [ADM-06](../adm-06-new-organization.md)
- [ ] GEO-01-G1: a production tile source for the web base map (`VITE_MAP_TILES_URL`); the default `tile.openstreetmap.org` is not allowed for heavy use. Same owner decision as the phone extract (GEO-04). [GEO-01](../geo-01-quadrant-map.md)
