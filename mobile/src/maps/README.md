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

The collapsible legend and point card use the same mapping. The card sits below
the map, can scroll independently at large text sizes, announces the selected
code/action/status, and supports Close and an empty-map tap. P10's Start callback
remains the caller's `useStartTask`; calendar cards have no capture action.

## Tiles and offline

- Stack: `@maplibre/maplibre-react-native` 11.5.1 (already a dependency, with its Expo plugin).
- Source: a Protomaps vector extract of Mérida (`backend/geography/map_data/merida.pmtiles`,
  about 4 MB, bbox -89.74,20.86,-89.52,21.08, zoom 0-15), (c) OpenStreetMap contributors (ODbL).
  Attribution is shown under the map.
- Our backend serves it at `GET /api/v1/map-tiles/merida.pmtiles` (public map data, no session).
  The app downloads it once into `Paths.document/maps/` and reads it with `pmtiles://file:///...`,
  so it works offline. No request ever goes to `tile.openstreetmap.org`.
- Regenerate or enlarge the extract with `pmtiles extract https://build.protomaps.com/<YYYYMMDD>.pmtiles
merida.pmtiles --bbox=... --maxzoom=15` (go-pmtiles).
- No glyphs or sprites are bundled: road names and place labels are not drawn; the app draws
  point and zone labels itself.
