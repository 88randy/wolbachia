import { Layer, Source } from "react-map-gl/maplibre";
import { web } from "@wolbachia/tokens";
import { useMapTheme } from "../../quadrants/geography/use-map-theme";
import type { PolygonBody } from "./permit-geometry";
import { isBlocked, permitTone } from "./permit-status";
import type { PermitStatus } from "./permit-status";

const { strokeWidth, dash: dashPattern, fillOpacity } = web.mapZone;

/** Fill + outline in the status color; the outline is dashed when the permit blocks releases. */
export function PermitZoneLayers({
  polygon,
  status,
  id = "permit-zone",
}: {
  polygon: PolygonBody;
  status: PermitStatus;
  /** Source/layer id prefix; one per zone when a map draws several. */
  id?: string;
}) {
  const colors = useMapTheme();
  const color = colors.status[permitTone(status)].fg;
  const dash = isBlocked(status) ? { "line-dasharray": [...dashPattern] } : {};
  return (
    <Source id={id} type="geojson" data={{ type: "Feature", properties: {}, geometry: polygon }}>
      <Layer
        id={`${id}-fill`}
        type="fill"
        paint={{ "fill-color": color, "fill-opacity": fillOpacity }}
      />
      <Layer
        id={`${id}-line`}
        type="line"
        paint={{ "line-color": color, "line-width": strokeWidth, ...dash }}
      />
    </Source>
  );
}
