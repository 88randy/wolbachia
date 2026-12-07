# GEO-01: quadrant map with layers (W22)

- **Roles:** supervisor, coordinator (`quadrant.read`). `docs/web-screens.md:58` also lists the entomologist, who has only `quadrant.lookup` (GEO-01-G2). Courier dots come from SUP-02 (`courier_track.read`).
- **Goal:** see the organization's quadrants per center (color + pattern) on a base map, toggle layers (blocks, points, couriers), filter the side list, and open a quadrant record (W24).
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for the reads (R1–R4, plus courier layers from SUP-02) with the W22 Vitest files green. Base-map tiles come from `tile.openstreetmap.org` by default (GEO-01-G1).

## Diagram

```mermaid
sequenceDiagram
  actor U as Supervisor / Coordinator (W22)
  participant API as API
  participant OSM as Tile server (VITE_MAP_TILES_URL or tile.openstreetmap.org)
  U->>API: GET /quadrants/?page&page_size=25&center&search&ordering
  U->>OSM: raster tiles {z}/{x}/{y}.png
  U->>API: GET /quadrants/?code=WBF-01 (record)
  U->>API: GET /blocks/?quadrant=, GET /sampling-points/?quadrant= (all pages)
  U->>API: GET /shifts/positions/ (courier layer, courier_track.read)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W22 list + map | open | `GET /quadrants/?page&page_size=25` (`web/src/quadrants/geography/geography-query.ts`) | count 9 | filter | COMPLETO-RECORRIDO (R1) + Vitest `map-integration.test.tsx`, `resource-filters.test.tsx` |
| 2 | W22 | filter center, search | `?center=`, `?search=WBF` | 6; 1 | record | COMPLETO-RECORRIDO (R2) + Vitest `resource-filters.test.tsx` |
| 3 | W22 → W24 | open record by human code | `GET /quadrants/?code=WBF-01` | 1 row with current version | layers | COMPLETO-RECORRIDO (R3) + Vitest `w-15-access.test.tsx` |
| 4 | W22 layers | blocks, points | `GET /blocks/?quadrant=`, `GET /sampling-points/?quadrant=` (all pages) | 2 blocks, 4 points | — | COMPLETO-RECORRIDO (R4) + Vitest `drawing-controls.test.tsx` |
| 5 | W22 layers | couriers | `GET /shifts/positions/` | 3 dots | — | COMPLETO-RECORRIDO (SUP-02 S3) + Vitest `courier-layers.test.tsx` |
| 6 | W22 | base map | raster from `DEFAULT_TILES` (`map-source.ts:1`) | tiles load from OSM | — | COMPLETO-AUTO (Vitest `map-security.test.ts`); not replayed (no browser) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `geo02.py` (R1–R4, scratchpad `replay/b4`) as `demo-coordinator`; courier layer from `sup02.py` as supervisor-2.

- **R1–R4:** as in the table. `demo-entomologist-2` `GET /quadrants/` → 403.
- **Data left:** none from W22 (read-only); WBF-01 belongs to GEO-02.

## Lists, states and validations
- **List:** server paging 25, filters `center`, `search`, `code`; filters in the query string; record route by human code.
- **States:** `MapFallback.tsx` when the map cannot load (list stays usable); attribution in `MapAttribution.tsx`; color + pattern per center (`CenterLegend.tsx`).
- **Points/blocks:** loaded page by page until complete (bounded by quadrant).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Tile server unreachable | map area blank / fallback, list works | `MapFallback.tsx`; not replayed |
| No `courier_track.read` | courier layer hidden | Vitest `courier-layers.test.tsx` |
| Foreign or unknown code | unavailable state | Vitest `w-15-access.test.tsx` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/quadrants/geography/*.test.tsx` (map-integration, resource-filters, courier-layers, map-security, history-filters, w-15-access), `src/quadrants/point/*` | shared vitest run (see SUP-02) | pass (24 W23/W24 cases skipped, see GEO-02) |
| Backend | `test_geography_b_11.py`, `test_geography_measurements.py` | pytest `wbflows-api-1`, `wbf_b` | pass except the env-only openapi export test |

## Gaps found in this flow
- **GEO-01-G1:** the web base map defaults to `https://tile.openstreetmap.org/{z}/{x}/{y}.png` (`web/src/quadrants/geography/map-source.ts:1`), overridable with `VITE_MAP_TILES_URL`. Fine for a demo; for production the OSM tile usage policy (CLAUDE.md lessons) asks heavy users to use another source. The phone already uses a self-hosted extract (GEO-04). Blocks integral test: no. Production: yes until a source is configured. Destination: #18 / owner decision.
- **GEO-01-G2:** `docs/web-screens.md:58` gives W22 to ENT, but the entomologist has only `quadrant.lookup` (403 on the list). Blocks: no / depends on owner. Destination: owner question, then #431 (roles matrix).

## Questions for the owner
1. Which tile source for the web base map in production (self-hosted extract like the phone, or a provider)?
2. Should the entomologist see W22?
