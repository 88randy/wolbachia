import { View } from "react-native";
import { MapPointTitle } from "./MapPointTitle.tsx";
import type { MapPoint } from "./map-types.ts";
import { MapPointSummary } from "./MapPointSummary.tsx";

/** Keep controls separate from the live summary so TalkBack can reach every action. */
export function MapPointHeading({
  point,
  onClose,
}: {
  readonly point: MapPoint;
  readonly onClose?: () => void;
}) {
  return (
    <View>
      <MapPointTitle point={point} onClose={onClose} />
      <MapPointSummary point={point} />
    </View>
  );
}
