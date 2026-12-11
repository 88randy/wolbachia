---
id: 101
status: "Accepted (#110, lead decisions supplied by owner)"
owner: "Owner / lead"
---
B-13 #110 bundle producers: dependency domains are not merged. Register fixed assignments/supplies/permits/eligibility/history/map_manifests sections from AppConfig.ready(), one producer per key with schema_version, build(ctx), serializer; duplicates fail configuration and absent sections are empty. [ASSUMPTION] Contracts only, no domain handlers; native store is M-01.
