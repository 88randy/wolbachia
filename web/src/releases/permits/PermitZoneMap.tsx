import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import Map from "react-map-gl/maplibre";
import type { MapRef } from "react-map-gl/maplibre";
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
import { PermitZoneLegend } from "./PermitZoneLegend";
import { PermitZoneRecenter } from "./PermitZoneRecenter";

/** A tiny or one-point zone must not zoom in past street level. */
const FIT_MAX_ZOOM = MAX_MAP_ZOOM - 2;
const FIT = { padding: spacing[3], maxZoom: FIT_MAX_ZOOM };

interface Props {
  source: MapSource;
  polygon: PolygonBody;
  status: PermitStatus;
  onFailure: () => void;
}

function useBaseStyle({ url, isRaster }: MapSource) {
  return useMemo(() => baseMapStyle({ url, isRaster, attribution: "" }), [url, isRaster]);
}

/** Read-only official zone, fitted to its bounds; the map canvas is keyboard-operable (arrows, +/-). */
export default function PermitZoneMap({ source, polygon, status, onFailure }: Props) {
  const { t } = useTranslation();
  const mapRef = useRef<MapRef>(null);
  const mapStyle = useBaseStyle(source);
  const bounds = polygonBounds(polygon);
  const recenter = () => {
    mapRef.current?.fitBounds(bounds, FIT);
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="h-72 overflow-hidden rounded-xl border border-line">
        <Map
          ref={mapRef}
          initialViewState={{ bounds, fitBoundsOptions: FIT }}
          mapStyle={mapStyle}
          maxZoom={MAX_MAP_ZOOM}
          workerUrl={workerUrl}
          attributionControl={false}
          onError={onFailure}
          locale={{ "Map.Title": t("permits.zone.viewLabel") }}
        >
          <PermitZoneLayers polygon={polygon} status={status} />
          <PermitZoneLegend status={status} />
          <MapAttribution source={source.attribution} />
        </Map>
      </div>
      <PermitZoneRecenter onRecenter={recenter} />
    </div>
  );
}
