import "maplibre-gl/dist/maplibre-gl.css";
import { useTranslation } from "react-i18next";
import Map, { Layer, Source } from "react-map-gl/maplibre";
import type { LayerProps } from "react-map-gl/maplibre";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { spacing, web } from "@wolbachia/tokens";
import { MAX_MAP_ZOOM } from "../geography/map-source";
import { baseMapStyle } from "../geography/map-features";
import { MapAttribution } from "../geography/MapAttribution";
import { MapFallback } from "../geography/MapFallback";
import { useMapDisplay } from "../geography/use-map-display";
import { useMapTheme } from "../geography/use-map-theme";
import styles from "../geography/geography.module.css";
import type { QuadrantImport } from "./use-quadrant-import";

type Feature = QuadrantImport["features"][number];

function previewData(features: readonly Feature[]) {
  return {
    type: "FeatureCollection" as const,
    features: features.flatMap((row) =>
      row.geometry
        ? [
            {
              type: "Feature" as const,
              properties: { outcome: row.outcome, code: row.code },
              geometry: row.geometry,
            },
          ]
        : [],
    ),
  };
}

function bounds(features: readonly Feature[]): [[number, number], [number, number]] | null {
  const vertices = features.flatMap((row) => row.geometry?.coordinates[0] ?? []);
  if (!vertices.length) return null;
  const longitudes = vertices.map((point) => Number(point[0]));
  const latitudes = vertices.map((point) => Number(point[1]));
  return [
    [Math.min(...longitudes), Math.min(...latitudes)],
    [Math.max(...longitudes), Math.max(...latitudes)],
  ];
}

const IS_VALID = ["==", ["get", "outcome"], "valid"] as const;
type Colors = ReturnType<typeof useMapTheme>;

function fillLayer(colors: Colors): LayerProps {
  return {
    id: "import-fill",
    type: "fill",
    paint: {
      "fill-color": [
        "case",
        IS_VALID,
        colors.status.success.bg,
        colors.status.critical.bg,
      ] as never,
      "fill-opacity": 0.5,
    },
  };
}

/** Valid polygons: solid success outline; invalid: dashed critical outline (never color alone). */
function outcomeLayers(colors: Colors): LayerProps[] {
  const isValid = IS_VALID;
  return [
    fillLayer(colors),
    {
      id: "import-valid",
      type: "line",
      filter: isValid as never,
      paint: { "line-color": colors.status.success.fg, "line-width": web.focus.ring.width },
    },
    {
      id: "import-invalid",
      type: "line",
      filter: ["!=", ["get", "outcome"], "valid"],
      paint: {
        "line-color": colors.status.critical.fg,
        "line-width": web.focus.ring.width,
        "line-dasharray": [web.icon.sm, web.focus.ring.width],
      },
    },
  ];
}

/** Lazy: MapLibre loads only when a preview exists. The table beside it carries the same data. */
export default function ImportPreviewMap({ features }: { features: readonly Feature[] }) {
  const { t } = useTranslation();
  const map = useMapDisplay();
  const colors = useMapTheme();
  const area = bounds(features);
  if (map.hasFailed || !map.source || !area) return <MapFallback />;
  return (
    <div className={styles.canvas}>
      <Map
        key={JSON.stringify(area)}
        locale={{ "Map.Title": t("mapEditor.import.mapLabel") }}
        initialViewState={{ bounds: area, fitBoundsOptions: { padding: spacing[3] } }}
        mapStyle={baseMapStyle(map.source)}
        maxZoom={MAX_MAP_ZOOM}
        workerUrl={workerUrl}
        attributionControl={false}
        onError={map.fail}
      >
        <Source id="quadrant-import" type="geojson" data={previewData(features)}>
          {outcomeLayers(colors).map((layer) => (
            <Layer key={layer.id} {...layer} />
          ))}
        </Source>
        <MapAttribution source={map.source.attribution} />
      </Map>
    </div>
  );
}
