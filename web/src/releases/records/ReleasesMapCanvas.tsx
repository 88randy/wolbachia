import { MapPin } from "lucide-react";
import Map, { Marker } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useTranslation } from "react-i18next";
import { spacing } from "@wolbachia/tokens";
import { baseMapStyle } from "../../quadrants/geography/map-features";
import { MAX_MAP_ZOOM } from "../../quadrants/geography/map-source";
import type { MapSource } from "../../quadrants/geography/map-source";
import { MapAttribution } from "../../quadrants/geography/MapAttribution";

export interface ReleaseMarker {
  code: string;
  lng: number;
  lat: number;
}

interface Props {
  markers: readonly ReleaseMarker[];
  source: MapSource;
  onFailure: () => void;
}

const FIT = { padding: spacing[4], maxZoom: MAX_MAP_ZOOM - 2 };

function boundsOf(markers: readonly ReleaseMarker[]): [[number, number], [number, number]] {
  const lngs = markers.map((marker) => marker.lng);
  const lats = markers.map((marker) => marker.lat);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}

/** The release points of the current page; loaded lazily so the map library stays out of the main bundle. */
export function ReleasesMapCanvas({ markers, source, onFailure }: Props) {
  const { t } = useTranslation();
  return (
    <Map
      initialViewState={{ bounds: boundsOf(markers), fitBoundsOptions: FIT }}
      mapStyle={baseMapStyle(source)}
      maxZoom={MAX_MAP_ZOOM}
      workerUrl={workerUrl}
      attributionControl={false}
      onError={onFailure}
      locale={{ "Map.Title": t("releases.map.label") }}
    >
      {markers.map((marker) => (
        <Marker key={marker.code} anchor="bottom" longitude={marker.lng} latitude={marker.lat}>
          <MapPin aria-hidden="true" className="size-6 fill-action text-surface" />
        </Marker>
      ))}
      <MapAttribution source={source.attribution} />
    </Map>
  );
}
