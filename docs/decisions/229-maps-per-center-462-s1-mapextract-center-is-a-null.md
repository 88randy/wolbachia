---
id: 229
status: "Accepted"
owner: "Orchestrator"
---
Maps per center (#462 S1): `MapExtract.center` is a nullable same-organization FK fixed at registration; a center's own extracts serve it exclusively, centers without one use organization-wide extracts, and inside that set the smallest containing extract wins (#461). Insert-only `MapViewVersion` (organization or center) feeds `map_view` in `/me/` and the field bootstrap with the chain center view -> organization view -> quadrant bounds -> extract bounds -> null; clients drop hard-coded city coordinates and fall back to a world view. Regional extracts are cut with the `pmtiles extract` CLI (go-pmtiles, BSD-3-Clause) as an operator step, never a runtime dependency.
