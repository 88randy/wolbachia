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
  return (
    <Map {...map} mapStyle={props.mapStyle}>
      <MapCamera
        view={view}
        hasFitTargets={props.fitToPoints === true && props.points.length > 0}
        locateCenter={props.locateCenter}
      />
      <MapLayers {...props} zoom={zoom} />
    </Map>
  );
}
