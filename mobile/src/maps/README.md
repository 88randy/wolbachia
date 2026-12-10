# Offline map (`MapView`)

Embeddable map for the day map (P10) and the point/zone context in the ovitrap, release and
shift screens. Place it inside a plain flex `View` (never a scroll container).

```tsx
<MapView points={points} zones={zones} selectedId={id} onSelectPoint={setId} />
```

- `points`: `{ id, lat, lng, label, statusLabel, tone, icon }` (status is icon + text).
- `zones`: `{ id, label, ring: [lng, lat][], tone, patternIndex }` (color + dash pattern + label).
- The directions button ("Cómo llegar") opens the external maps app through a `geo:` URI and
  appears when `selectedId` matches a point. Hide it with `showDirections={false}`.
- The user location shows only when foreground location is already granted (no prompt here).

## Day maps (#385)

P10 supplies the existing day location/permission flow to the 48 dp locate control.
It fits pending task identities once, then preserves manual camera movement while
captures and receipts update. A single point opens at street zoom. The empty-day
message is inline and remains visible before offline tiles finish loading.

`task-map-presentation.ts` is the shared P10/P33b status and action vocabulary.
Below zoom 15, only `MapPointDots` layers render: status color plus a ring (pending),
bullseye (in progress), solid disk (phone saved), right dot (sent), top dot (in review),
left and right dots (rejected), or bottom dot (unknown). These patterns distinguish
statuses without color, fonts or native annotation views in a dense overview.
At zoom 15 and above, only `ViewAnnotation` markers render, with separate status/action
glyphs and code/status text. Selecting a point never stacks both representations.
Next point still reaches every identity, including two actions at the same location;
the selected street annotation renders last. Android annotation bitmaps explicitly
refresh after same-size presentation changes. Action labels reuse Mi ruta's keys.

The persistent sheet alternates between legend and selected point. It scrolls
independently at large text sizes, announces the selected code/action/status,
and supports Close and an empty-map tap. P10's Start callback
remains the caller's `useStartTask`; calendar cards have no capture action.

## Field presentation (#395)

P10 adds the S05 progress summary and Lista/Mapa segmented navigation. Shared
status chips filter markers locally; filtering out a selected point clears the
selection. P33b uses the same navigation, filters, pins, legend and sheet while
retaining its read-only capture contract. Track lines use the route action color.

The nonmodal Reanimated sheet has peek/half/full detents, a native PanResponder
grip, accessible expand/collapse actions and system reduced motion. Locate,
legend and next-point controls travel in the same transform. Primary directions
and Start actions stay outside the bounded scrolling details. No scrim or new
dependency is used. MapLibre content insets update only at settled detents; the first
measurement places the sheet at peek immediately before mounting the initial camera fit.
One responder survives rerenders during a drag; live updates preserve manual panning.

At zoom 15 and above, every pin shows its folio code and status glyph; selected pins
grow with a ring, and the next task is emphasized. Below zoom 15 there are only patterned dots,
without labels. Dense low-zoom views retain distinct patterned dots
rather than clustering. The next selector still reaches co-located identities.
Distances use whole meters, decimal kilometers below 100 km and grouped whole
kilometers beyond; due dates use organization-local today/yesterday where useful.
Risk/block metadata is shown only when supplied. Weak GPS uses the existing
saved accuracy rule; outside notices require an actual downloaded quadrant ring.
Empty days stay in the sheet; missing offline tiles offer the point list and retry.

Tests: `map-polish-markers`, `map-status-filter`, `map-status-controls`,
`map-sheet-state`, `map-sheet-ui`, `map-polish-states` and `day-map-notices`, plus
the existing day/calendar map, live-update and day-plan regressions. Host rendering
and the synthetic browser preview do not qualify native MapLibre bitmaps, gestures,
TalkBack or the S24's real task density.

## Full-screen day map (#436)

`MapView` takes an optional `chrome` prop (P10 only; the calendar map keeps the classic layout).
With it the map fills the screen and the filter row, route header and stacked notices disappear:

- `MapFloatingTop`: progress pill (`1/34`, Mi ruta's total), one filter button that opens
  `MapFilterSheet` (status chips with day-wide counts), the list toggle, and `MapNoticePill`.
- `MapNoticePill`: counts the notices, expands on tap to their full text and actions, and a
  dismissal lasts until the set of notices (`signature`) changes. It never reserves map space.
- The sheet rests at a one-row peek (`MapPeekRow`: "Sigue: <point> · status · Empezar"; empty day and
  loading show their own message). Selecting a point opens half (`selectSnap`), close returns to peek,
  and the full detent stops below the floating row (`CompactSheet.topReserve`).
- Locate, next point and legend stay above the sheet; next point works with nothing selected.

## Tiles and offline

- Stack: `@maplibre/maplibre-react-native` 11.5.1 (already a dependency, with its Expo plugin).
- Source: the organization's map extracts (#461). The sync manifest (map_manifests, one row per
  quadrant) names the exact file: extract code, version, size and SHA-256. A Protomaps vector
  extract, (c) OpenStreetMap contributors (ODbL); attribution is shown under the map.
- The backend serves it at GET /api/v1/map-tiles/<code>/<version>.pmtiles?sha256=<hash> (public map
  data, no session, immutable). map-install.ts downloads to <code>-<version>.pmtiles.part under
  Paths.document/maps/, checks free space, size and SHA-256, then renames it and only then removes
  older versions of that extract. A failed download or hash keeps the previous file
  (map_verification_failed, map_storage_full). The renderer reads pmtiles://file:///..., so it
  works offline. No request ever goes to ile.openstreetmap.org.
- eatures/shift-open/map-preparation.ts decides readiness: every day quadrant needs a manifest row
  whose file is present and verified (hasCoverage). Departure blocks on it when the rule
  departure_requires_offline_map is 1 and names the uncovered quadrants.
- A map with nothing to show opens at the bundle's `map_view` (#462: center view, organization view,
  quadrant or extract bounds; cached by `map-view-cache.ts`), then at the extract's PMTiles header
  bounds (cachedTilesBounds), then the world. Publishing a new extract version is a backend task
  (publish_map_extract, see `backend/geography/README.md`). The renderer opens the newest cached
  extract file only, so a courier whose quadrants span two extracts sees one of them.
- No glyphs or sprites are bundled: road names and place labels are not drawn; the app draws
  point and zone labels itself.
