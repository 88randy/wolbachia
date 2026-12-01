import { Layer, Source } from "react-map-gl/maplibre";
import { web } from "@wolbachia/tokens";
import { useMapTheme } from "../../quadrants/geography/use-map-theme";
import type { PolygonBody } from "./permit-geometry";
import { isBlocked, STATUS_TONE } from "./permit-status";
import type { PermitStatus } from "./permit-status";

const { strokeWidth, dash: dashPattern, fillOpacity } = web.mapZone;

/** Fill + outline in the status color; the outline is dashed when the permit blocks releases. */
export function PermitZoneLayers({
  polygon,
  status,
}: {
  polygon: PolygonBody;
  status: PermitStatus;
}) {
  const colors = useMapTheme();
  const color = colors.status[STATUS_TONE[status]].fg;
  const dash = isBlocked(status) ? { "line-dasharray": [...dashPattern] } : {};
  return (
    <Source
      id="permit-zone"
      type="geojson"
      data={{ type: "Feature", properties: {}, geometry: polygon }}
    >
      <Layer
        id="permit-zone-fill"
        type="fill"
        paint={{ "fill-color": color, "fill-opacity": fillOpacity }}
      />
      <Layer
        id="permit-zone-line"
        type="line"
        paint={{ "line-color": color, "line-width": strokeWidth, ...dash }}
      />
    </Source>
  );
}
