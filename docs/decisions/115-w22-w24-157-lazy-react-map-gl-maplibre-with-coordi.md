---
id: 115
status: "Accepted (#157, lead decisions supplied by owner; archive availability assumption remains)"
owner: "Owner / lead"
---
W22-W24 (#157): lazy react-map-gl/maplibre with coordinate/table equivalence; configurable HTTPS raster/style source via VITE_MAP_TILES_URL and VITE_MAP_ATTRIBUTION. Until the IN10 organization archive exists, default to standard OSM raster for light interactive web use only, visible linked attribution, max zoom 19, no tile requests before opening the map, no bulk/prefetch/offline cache. Build CSP admits only the configured origin plus self and blob workers; origin-only Referer exposes no record/reset paths. Production must switch to the licensed organization tile service. Drafts remain in memory; scope changes remove obsolete geography contexts; every write is explicit and guarded, never replayed after reauthentication.
