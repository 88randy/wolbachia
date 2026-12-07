# GEO-02: new quadrant, version, blocks and points (W23, W24, journey R2)

- **Roles:** coordinator (`quadrant.publish`, `sampling_point.create`). `docs/web-screens.md:59-60` also list the entomologist, who cannot publish or read quadrants (GEO-02-G3). The map editor itself is [GEO-03](geo-03-map-editor.md).
- **Goal:** create a quadrant, add blocks (with a suggestion) and four sampling points each, publish a new quadrant version that resolves every point left outside, version blocks and points; everything append-only with revisions.
- **Priority:** P2.
- **Status:** PARCIAL. The API path is COMPLETO-RECORRIDO (G1–G18). The W23/W24 Vitest cases for publication, blocks, recovery, retention and accessibility are skipped since the editor moved to terra-draw (GEO-02-G4), so the web screens cannot be COMPLETO-RECORRIDO. No overlap check between quadrants or blocks (GEO-02-G1).

## Diagram

```mermaid
sequenceDiagram
  actor K as Coordinator (W23/W24)
  participant API as API
  K->>API: POST /quadrants/ {code, center, geometry}
  K->>API: GET /blocks/suggestion/?quadrant=
  K->>API: POST /blocks/ {quadrant, code, geometry}
  K->>API: POST /sampling-points/ {block, code, location} (x4, spacing warning 50 m)
  K->>API: POST /quadrants/{id}/versions/ {expected_revision, geometry, point_resolutions[keep|move|remove + evidence]}
  API-->>K: 409 unresolved_points / stale_revision, or 201 rev+1
  K->>API: POST /sampling-points/{id}/versions/, POST /blocks/{id}/versions/
  K->>API: GET /quadrants/{id}/versions/
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W23 | create quadrant | `POST /quadrants/` (`use-editor-saves.ts:81-150`) | 201 rev 1; open ring 400 `invalid_geometry`; duplicate 400 `duplicate_code` | blocks | COMPLETO-RECORRIDO (G1–G3); Vitest skipped |
| 2 | W24 | block suggestion | `GET /blocks/suggestion/` | 200, 4 points, `requires_review` | create | COMPLETO-RECORRIDO (G4) |
| 3 | W24 | create blocks | `POST /blocks/` | 201; crossing the edge → 400 `block_outside_quadrant`; overlapping blocks accepted | points | COMPLETO-RECORRIDO (G5–G6); GEO-02-G1 |
| 4 | W24 | create points | `POST /sampling-points/` | 201; outside block → 400 `point_outside_geometry`; duplicate code 400; spacing < 50 m → warning | version | COMPLETO-RECORRIDO (G7–G9) + Vitest `point-page.test.tsx` |
| 5 | W23 | publish version | `POST /quadrants/{id}/versions/` | no resolution → 409 `unresolved_points`; stale → 409 `stale_revision`; blank evidence → 400; remove P2 + evidence → 201 rev 2 | history | COMPLETO-RECORRIDO (G10–G14); Vitest skipped |
| 6 | W24 | move point / version block | `POST /sampling-points/{id}/versions/`, `POST /blocks/{id}/versions/` | point version 2; block shrink leaving points → 409 `unresolved_points` | — | COMPLETO-RECORRIDO (G15–G17) + Vitest `point-history.test.ts` |
| 7 | W24 | history | `GET /quadrants/{id}/versions/` | 2 versions | — | COMPLETO-RECORRIDO (G18) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `geo02.py` (scratchpad `replay/b4`) as `demo-coordinator`. Quadrant WBF-01 (`4a854f35-…`), center C-DEMO-01, no couriers assigned.

- **Permissions:** entomologist-2 `GET /quadrants/` 403, `POST /sampling-points/` 403; supervisor-2 `POST /quadrants/` 403.
- **G5–G6:** blocks B1 and B2 overlap by about 20 m and both return 201.
- **G9:** P4 is about 23 m from P1; created (warning only).
- **G12–G14:** version 2 shrinks the quadrant; P2 must be resolved; blocks keep their old geometry beyond the new edge (no check, GEO-02-G2).
- **Data left:** WBF-01 (later rev 5 via SUP-09), blocks WBF-01-B1/B2, points P1–P6 (P2 retired, P4 moved), versions as listed in SUP-09.

## Lists, states and validations
- **Validation:** closed rings, geometry inside parent, unique codes per organization (≤ 50 chars, `backend/geography/services.py` `_code`), mandatory resolution with evidence for every outside point, `expected_revision` on every version.
- **Not validated:** overlap between quadrants or blocks; blocks against a shrunk quadrant.
- **No delete:** points are retired through a resolution; versions append.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Another coordinator published first | 409 `stale_revision`, nothing written | G13 |
| Points left outside | 409 `unresolved_points` with the list | G12, G17 |
| Session lost while drafting | draft kept (skipped Vitest `w-15-session`, `w-15-recovery`) | NO VERIFICADO in the editor |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/quadrants/point/point-page.test.tsx` (5), `point-history.test.ts` (5); skipped: `w-15.test.tsx:21`, `w-15-blocks.test.tsx:55,189,255,303`, `w-15-recovery.test.tsx:68,183,240`, `w-15-retention.test.tsx:77`, `w-15-accessibility.test.tsx:101`, `w-15-session.test.tsx` | shared vitest run (see SUP-02) | 83 pass, 24 skipped |
| Backend | `test_geography_b_11.py`, `test_geography_measurements.py` | pytest `wbflows-api-1`, `wbf_b`, `--reuse-db` | pass; 1 failure `test_exported_geography_contract_matches_live_schema` (FileNotFoundError `/packages/api-client/openapi.yaml`: the container has no `packages/`, environment only) |

## Gaps found in this flow
- **GEO-02-G1:** no overlap check between quadrants or between blocks (`backend/geography/services.py` `create_quadrant`, `_check_block_geometry` checks only containment). Blocks integral test: no. Production: yes (a point can belong to two blocks' areas; counts by block become ambiguous). Destination: owner question, then new issue.
- **GEO-02-G2:** a new quadrant version does not check that blocks still fit inside it. Blocks: no / low. Destination: backlog (same issue as G1 if opened).
- **GEO-02-G3:** `docs/web-screens.md:59-60` give W23/W24 to ENT; the entomologist cannot read or publish. Blocks: no / owner. Destination: owner question, then #431 (roles matrix).
- **GEO-02-G4:** 24 W23/W24 Vitest cases skipped by commit 7adacd97 ("port each case to a map-editor test (terra-draw cannot be driven from jsdom)"); never ported. Blocks integral test: no. Production: yes (no automated guard on publication UI). Destination: backlog (port the cases to map-editor tests; at least one e2e for publish).

## Questions for the owner
1. May blocks (or quadrants) overlap?
2. Should the entomologist edit quadrants, blocks and points?
