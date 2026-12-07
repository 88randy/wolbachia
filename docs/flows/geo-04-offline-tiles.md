# GEO-04: offline map tiles on the phone

- **Roles:** courier phone (no special grant: the extract is public); the organization rule `departure_requires_offline_map`. Day plan and map screen: [FLD-03](fld-03-day-plan.md); shift open: [FLD-01](fld-01-open-shift.md).
- **Goal:** the phone downloads a licensed offline base map once, renders quadrants, points and tasks on it without network, and (when the rule says so) a shift cannot depart without the map.
- **Priority:** P2.
- **Status:** PARCIAL. The server serves one static Protomaps extract (M1–M7) and the phone downloads and caches it (COMPLETO-AUTO by code; no test of the download). The manifest path the rule and coverage logic depend on has no producer in the backend, so `map_manifest_ready` is always false (GEO-04-G1). On-device rendering is NO VERIFICADO.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier phone
  participant API as API
  C->>API: GET /api/v1/map-tiles/merida.pmtiles (AllowAny, full body, no Range)
  C->>C: write maps/merida.pmtiles.part -> rename (min 1024 bytes)
  C->>C: MapViewport: pmtiles:// vector style, ODbL attribution
  C->>API: GET /field/bootstrap/ -> map_manifests [] , map_manifest_ready false
  Note over C,API: no producer publishes map_manifests; departure_requires_offline_map = 0
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P10 map / shift open | download extract | `GET /map-tiles/merida.pmtiles` (`backend/geography/map_tiles.py`, `mobile/src/maps/map-tiles-cache.ts`) | 200, 4,068,764 bytes, PMTiles v3, `Cache-Control: public, max-age=86400` | render | COMPLETO-RECORRIDO server (M1); phone COMPLETO-AUTO by code, no test |
| 2 | phone | resume / partial download | `Range: bytes=0-126` | ignored, 200 full body | — | M2; GEO-04-G2 |
| 3 | phone | unknown extract | `GET /map-tiles/cdmx.pmtiles` | 404 | — | COMPLETO-RECORRIDO (M3) |
| 4 | P10 | render offline | `MapViewport.tsx`, `map-style.ts`, `use-map-tiles.ts` | cached-first; without tiles shows `MapUnavailable` with retry and the list | — | COMPLETO-AUTO (`map-polish-states` "no downloaded map keeps the list fallback reachable…"); device NO VERIFICADO |
| 5 | bootstrap | manifest readiness | `GET /field/bootstrap/` | `map_manifest_ready false`, `map_manifests []` | shift open | ROTO by design gap (M5, GEO-04-G1) |
| 6 | shift open | departure rule | `GET /field/rules/` | `departure_requires_offline_map = 0` | — | COMPLETO-RECORRIDO (M6) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `geo04.py` (scratchpad `replay/b4`).

- **M1–M3:** as in the table.
- **M4:** header zoom 0–15, bounds lon -89.74 … -89.52, lat 20.86 … 21.08.
- **M7:** all 9 demo quadrants lie inside the extract bounds.
- **M5–M6:** courier-4 bootstrap and rules as in the table.
- **Data left:** none (read-only).

## Lists, states and validations
- **Phone states:** downloading, ready, unavailable with retry; the task list stays usable without a map.
- **Server:** one allow-listed extract (`AVAILABLE_EXTRACTS = {"merida"}`); no auth, no organization scoping (public OSM-derived data).
- **License:** ODbL attribution shown on the phone map (`MapSurface`); tiles self-hosted, so the `tile.openstreetmap.org` usage policy (CLAUDE.md lessons) does not apply to the phone.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Download interrupted | `.part` file discarded; next attempt starts from zero (no Range) | `map-tiles-cache.ts`; M2 |
| File smaller than 1024 bytes | refused | `map-tiles-cache.ts:4` |
| Extract updated on the server | phone keeps the old file forever (never re-downloads) | GEO-04-G3 |
| Manifest hash/size mismatch | map not ready | `m-04` "AC map: Ready requires coverage and licensed files matching manifest size/hash" (logic only; no manifests exist) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-04`, `m-06`, `day-map-entry`, `day-map-live`, `day-map-notices`, `map-polish-states`, `map-day-behavior` | `cd mobile && node --experimental-strip-types --test test/<file>` | 92/92 pass; no test covers `map-tiles-cache` |
| Backend | `test_field_sync_b_13.py::test_map_readiness_requires_complete_licensed_asset_metadata` | pytest `wbflows-api-1`, `wbf_b` | pass |

## Gaps found in this flow
- **GEO-04-G1:** `map_manifests` is a bootstrap section (`backend/field_sync/producers.py:23`, readiness at `:136`) but no `BundleProducer("map_manifests")` is registered anywhere, so manifests are always empty and `map_manifest_ready` always false; manifest coverage on the phone (`mobile/src/features/day/map-coverage.ts`, `hasCoverage` at `:47` never called) is dead code. This refines FLD-03-G1: it is not only the seed. Actual tiles work through the static extract independently. Blocks integral test: no for the map (the extract loads); yes if the rule is set to 1. Production: yes (the rule cannot be enabled). Destination: owner question, then new issue (either a manifest producer for the extract or remove the manifest path).
- **GEO-04-G2:** no HTTP Range / resume; a 4 MB download restarts from zero on a weak signal. Blocks: no / low. Destination: backlog.
- **GEO-04-G3:** one fixed extract with no version or update path; the phone never re-downloads (the 24 h Cache-Control is not used). New neighborhoods or other cities need an app-side change. Blocks: no / yes for growth. Destination: backlog (with G1 if opened).
- **Phone (NO VERIFICADO, #431):** download on first map open, offline rendering of quadrants/points on the S24, behaviour with airplane mode.

## Questions for the owner
1. Should departure require the offline map (rule `departure_requires_offline_map`)? If yes, the manifest producer is needed first.
2. Is the Mérida extract enough for the pilot area, and who updates it?
