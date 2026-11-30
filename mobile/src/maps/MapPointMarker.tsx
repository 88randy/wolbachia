import { ViewAnnotation } from "@maplibre/maplibre-react-native";
import { MapMarkerContent } from "./MapMarkerContent.tsx";
import type { MapPoint } from "./map-types.ts";
import { useMarkerRefresh } from "./use-marker-refresh.ts";

interface Props {
  readonly point: MapPoint;
  readonly isSelected: boolean;
  readonly hasLabel?: boolean;
  readonly onSelect: (id: string) => void;
}

/** Street annotation: status and action glyphs accompany the readable point label. */
export function MapPointMarker({ point, isSelected, hasLabel = true, onSelect }: Props) {
  const marker = useMarkerRefresh(point, { isSelected, hasLabel });
  return (
    <ViewAnnotation
      id={point.id}
      ref={marker}
      lngLat={[point.lng, point.lat]}
      selected={isSelected}
      onPress={(event) => {
        event.stopPropagation();
        onSelect(point.id);
      }}
    >
      <MapMarkerContent
        point={point}
        isSelected={isSelected}
        hasLabel={hasLabel}
        onSelect={onSelect}
      />
    </ViewAnnotation>
  );
}
