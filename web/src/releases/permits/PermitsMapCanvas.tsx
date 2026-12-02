import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import Map from "react-map-gl/maplibre";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { spacing } from "@wolbachia/tokens";
import { baseMapStyle } from "../../quadrants/geography/map-features";
import { MAX_MAP_ZOOM } from "../../quadrants/geography/map-source";
import type { MapSource } from "../../quadrants/geography/map-source";
import { MapAttribution } from "../../quadrants/geography/MapAttribution";
import { polygonBounds } from "./permit-geometry";
import type { PolygonBody } from "./permit-geometry";
import type { PermitStatus } from "./permit-status";
import { PermitZoneLayers } from "./PermitZoneLayers";

export interface PermitZoneShape {
  code: string;
  polygon: PolygonBody;
  status: PermitStatus;
}

interface Props {
  zones: readonly PermitZoneShape[];
  source: MapSource;
  onFailure: () => void;
}

const FIT = { padding: spacing[4], maxZoom: MAX_MAP_ZOOM - 2 };

function boundsOf(zones: readonly PermitZoneShape[]): [[number, number], [number, number]] {
  const corners = zones.flatMap((zone) => polygonBounds(zone.polygon));
  return [
    [Math.min(...corners.map(([lng]) => lng)), Math.min(...corners.map(([, lat]) => lat))],
    [Math.max(...corners.map(([lng]) => lng)), Math.max(...corners.map(([, lat]) => lat))],
  ];
}

/** The official zones of the permits on the page (outline in the status color, dashed when blocked). */
export function PermitsMapCanvas({ zones, source, onFailure }: Props) {
  const { t } = useTranslation();
  const { url, isRaster } = source;
  const mapStyle = useMemo(() => baseMapStyle({ url, isRaster, attribution: "" }), [url, isRaster]);
  return (
    <Map
      initialViewState={{ bounds: boundsOf(zones), fitBoundsOptions: FIT }}
      mapStyle={mapStyle}
      maxZoom={MAX_MAP_ZOOM}
      workerUrl={workerUrl}
      attributionControl={false}
      onError={onFailure}
      locale={{ "Map.Title": t("permits.map.label") }}
    >
      {zones.map((zone) => (
        <PermitZoneLayers
          key={zone.code}
          id={`zone-${zone.code}`}
          polygon={zone.polygon}
          status={zone.status}
        />
      ))}
      <MapAttribution source={source.attribution} />
    </Map>
  );
}
