import { View } from "react-native";
import type { ReactNode } from "react";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapPointActions } from "./MapPointActions.tsx";
import { MapPointDetails } from "./MapPointDetails.tsx";
import { MapPointHeading } from "./MapPointHeading.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";
import type { MapPoint } from "./map-types.ts";

/** The selected point stays below the map; large text can scroll within the card. */
export function MapFooter({
  point,
  showDirections,
  onStart,
  onClose,
  detailLevel = "expanded",
  actions,
}: {
  readonly point: MapPoint | null;
  readonly showDirections: boolean;
  readonly onStart?: (id: string) => void;
  readonly onClose?: () => void;
  readonly detailLevel?: "compact" | "expanded";
  readonly actions?: ReactNode;
}) {
  const styles = useStyles(createMapCardStyles);
  if (point === null) return null;
  return (
    <View style={styles.card}>
      <MapPointHeading point={point} onClose={onClose} />
      {detailLevel === "expanded" ? <MapPointDetails point={point} /> : null}
      {actions === undefined ? (
        <MapPointActions point={point} showDirections={showDirections} onStart={onStart} />
      ) : (
        actions
      )}
    </View>
  );
}
