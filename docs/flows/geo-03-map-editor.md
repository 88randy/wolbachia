# GEO-03: map editor for points and release points (W23 editor)

- **Roles:** coordinator (`quadrant.publish`, `sampling_point.create`; release points with the same grant). Permit overlay needs `permit.manage` (admin). Release planning that consumes release points: [REL-04](rel-04-plan-release.md).
- **Goal:** in one map editor (terra-draw), draw or move quadrants, blocks, sampling points and release points, see measurements and pending saves, and save each change as a new version.
- **Priority:** P2.
- **Status:** ROTO on master (4c6456d0); the 500 is fixed on `develop` (10b204f7), pending the milestone merge. Writes work through the API (E1–E8), but the editor loads release points with `GET /release-points/`, which returns 500 (REL-04-G1); the editor then shows no release points without any error (GEO-03-G1). The editor has no unit or e2e tests.

## Diagram

```mermaid
sequenceDiagram
  actor K as Coordinator (map editor)
  participant API as API
  K->>API: GET /quadrants/, /blocks/, /sampling-points/ (all pages)
  K->>API: GET /release-points/ (all pages) -> 500
  K->>API: GET /permits/ (only with permit.manage)
  K->>API: POST /sampling-points/{id}/versions/ (move point)
  K->>API: POST /release-points/ {quadrant, code, location}
  K->>API: POST /release-points/{id}/move/ {expected_revision, location}
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | editor | load layers | `GET /quadrants/`, `/blocks/`, `/sampling-points/` (`web/src/quadrants/editor/editor-query.ts`) | 200 | edit | COMPLETO-RECORRIDO (E1); no Vitest |
| 2 | editor | load release points | `GET /release-points/` (`editor-query.ts:84`) | 500; `use-editor-data.ts:56` falls back to an empty list | — | ROTO (E2, REL-04-G1) |
| 3 | editor | load permits | `GET /permits/` (`editor-query.ts:97-102`, only with `permit.manage`) | coordinator: not requested (403 if called) | — | COMPLETO-RECORRIDO (E3); GEO-03-G3 |
| 4 | editor | move a sampling point | `POST /sampling-points/{id}/versions/` (`use-editor-saves.ts:81-150`) | point version 2 | — | COMPLETO-RECORRIDO (GEO-02 G15) |
| 5 | editor | add release point | `POST /release-points/` | 201 `WBF-01-R1`; outside quadrant → 400 | move | COMPLETO-RECORRIDO (E5–E6) |
| 6 | editor | move release point | `POST /release-points/{id}/move/` | 201 version 2; stale → 409 | — | COMPLETO-RECORRIDO (E7–E8) |
| 7 | editor | quadrant/block versions | see [GEO-02](geo-02-quadrant-version.md) | — | — | see GEO-02 |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `geo02.py` (scratchpad `replay/b4`) as `demo-coordinator`, quadrant WBF-01.

- **E1:** quadrants, blocks, sampling points 200.
- **E2:** `GET /release-points/` → 500 (known regression a52cfdf8, REL-04-G1).
- **E3:** `GET /permits/` → 403 for the coordinator; the editor skips it, so the permit check is hidden.
- **E5–E8:** release point WBF-01-R1 created, moved (version 2), stale move 409, outside → 400.
- **Data left:** release point WBF-01-R1 version 2 on WBF-01.

## Lists, states and validations
- **Loads:** every layer is read page by page until complete (organization-sized, no server filter by viewport).
- **States:** pending-save panel, leave guard, outside decisions (`PendingPanel.tsx`, `LeaveGuard.tsx`, `OutsideDecisions.tsx`); a failed release-point query is shown as "no release points".
- **Validation:** same server rules as GEO-02; release points must be inside the quadrant; moves need `expected_revision`.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Release-point list fails | silent empty layer | E2; `use-editor-data.ts:24,56` |
| Stale release-point move | 409, nothing written | E8; `test_release_points_441.py` |
| Leave with unsaved changes | leave guard | code only (`LeaveGuard.tsx`); no test |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | none for `src/quadrants/editor/` | — | no tests |
| Backend | `test_release_points_441.py`, `test_geography_b_11.py` | pytest `wbflows-api-1`, `wbf_b` | pass (the list 500 is not covered, REL-04-G1) |

## Gaps found in this flow
- **GEO-03-G1:** release points cannot be listed (500, REL-04-G1) and the editor hides the failure as an empty layer (`web/src/quadrants/editor/use-editor-data.ts:56`). Blocks integral test: yes. Production: yes. Destination: the 500 is fixed on `develop` (10b204f7), pending the milestone merge to master. The silent empty layer (`use-editor-data.ts:56` hides load errors) remains: backlog.
- **GEO-03-G2:** the map editor has no unit or e2e tests (the old W23 cases are skipped, GEO-02-G4). Blocks: no. Production: yes (regressions go unseen). Destination: backlog (same item as GEO-02-G4).
- **GEO-03-G3:** without `permit.manage` the editor does not load permits, so a coordinator placing a release point gets no permit warning. Blocks: no / low. Destination: owner question.

## Questions for the owner
1. Should the coordinator see permit areas (read-only) while placing release points?
