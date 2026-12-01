import { memo } from "react";
import { MapPointDots } from "./MapPointDots.tsx";
import { MapPointMarkers } from "./MapPointMarkers.tsx";
import { MapTrackLine } from "./MapTrackLine.tsx";
import { MapUserLocation } from "./MapUserLocation.tsx";
import { MapZoneLayers } from "./MapZoneLayers.tsx";
import type { MapDisplayProps } from "./map-display-types.ts";
import { POINT_LABEL_ZOOM } from "./map-zoom.ts";

/** Share the point data across compact markers, selection and the readable labels. */
export const MapLayers = memo(function MapLayers({
  points,
  zones,
  lines,
  selectedId,
  onSelectPoint,
  zoom,
  hasLocation = false,
}: Pick<MapDisplayProps, "points" | "zones" | "lines" | "selectedId" | "onSelectPoint"> & {
  readonly zoom: number;
  readonly hasLocation?: boolean;
}) {
  return (
    <>
      <MapZoneLayers zones={zones} zoom={zoom} />
      <MapTrackLine lines={lines} />
      {zoom < POINT_LABEL_ZOOM ? (
        <MapPointDots points={points} selectedId={selectedId} onSelect={onSelectPoint} />
      ) : null}
      <MapUserLocation hasLocation={hasLocation} />
      {zoom >= POINT_LABEL_ZOOM ? (
        <MapPointMarkers points={points} selectedId={selectedId} onSelect={onSelectPoint} />
      ) : null}
    </>
  );
});
