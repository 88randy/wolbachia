import { Map } from "@maplibre/maplibre-react-native";
import type { StyleSpecification } from "@maplibre/maplibre-react-native";
import { MapCamera } from "./MapCamera.tsx";
import { MapLayers } from "./MapLayers.tsx";
import type { MapDisplayProps } from "./map-display-types.ts";
import type { LngLatPair } from "./map-types.ts";
import { useMapCanvas } from "./use-map-canvas.ts";

interface Props extends MapDisplayProps {
  readonly mapStyle: StyleSpecification;
  readonly locateCenter?: LngLatPair | null;
}

/** Native boundary: overview layer dots give way to readable annotations at street zoom. */
export function MapCanvas(props: Props) {
  const { map, view, zoom } = useMapCanvas(props);
  const isCameraReady = props.bottomPadding === undefined || props.bottomPadding > 0;
  return (
    <Map {...map} mapStyle={props.mapStyle}>
      {isCameraReady ? (
        <MapCamera
          view={view}
          hasFitTargets={props.fitToPoints === true && props.points.length > 0}
          locateCenter={props.locateCenter}
          focus={focusOf(props)}
          zoom={zoom}
        />
      ) : null}
      <MapLayers
        points={props.points}
        zones={props.zones}
        lines={props.lines}
        selectedId={props.selectedId}
        onSelectPoint={props.onSelectPoint}
        hasLocation={props.locate?.center != null}
        zoom={zoom}
      />
    </Map>
  );
}

/** The camera target of a "next point" request, as coordinates. */
function focusOf({
  focus,
  points,
  topReserve = 0,
  bottomPadding = 0,
  focusBottom = bottomPadding,
}: Pick<Props, "focus" | "points" | "topReserve" | "bottomPadding" | "focusBottom">) {
  const point = focus ? points.find((candidate) => candidate.id === focus.id) : undefined;
  // The camera centers above the current inset; the point belongs midway between the top
  // controls and the sheet's settled top, so it shifts by half of what differs.
  const shiftDown = topReserve + bottomPadding - focusBottom;
  return focus && point
    ? { center: [point.lng, point.lat] as const, nonce: focus.nonce, shiftDown }
    : null;
}
