import { MapPointDots } from "./MapPointDots.tsx";
import { MapPointMarkers } from "./MapPointMarkers.tsx";
import { MapTrackLine } from "./MapTrackLine.tsx";
import { MapUserLocation } from "./MapUserLocation.tsx";
import { MapZoneLayers } from "./MapZoneLayers.tsx";
import type { MapDisplayProps } from "./map-display-types.ts";
import { POINT_LABEL_ZOOM } from "./map-zoom.ts";

/** Share the point data across compact markers, selection and the readable labels. */
export function MapLayers({
  points,
  zones,
  lines,
  selectedId,
  onSelectPoint,
  zoom,
  locate,
}: MapDisplayProps & { readonly zoom: number }) {
  return (
    <>
      <MapZoneLayers zones={zones} zoom={zoom} />
      <MapTrackLine lines={lines} />
      {zoom < POINT_LABEL_ZOOM ? <MapPointDots points={points} onSelect={onSelectPoint} /> : null}
      <MapUserLocation hasLocation={locate?.center != null} />
      {zoom >= POINT_LABEL_ZOOM ? (
        <MapPointMarkers points={points} selectedId={selectedId} onSelect={onSelectPoint} />
      ) : null}
    </>
  );
}
