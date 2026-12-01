import { View } from "react-native";
import type { ReactNode } from "react";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { MapPointHeading } from "./MapPointHeading.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";
import type { MapPoint } from "./map-types.ts";

/** The selected point stays below the map; large text can scroll within the card. */
export function MapFooter({
  point,
  onClose,
  children,
}: {
  readonly point: MapPoint | null;
  readonly onClose?: () => void;
  readonly children?: ReactNode;
}) {
  const styles = useStyles(createMapCardStyles);
  if (point === null) return null;
  return (
    <View style={styles.card}>
      <MapPointHeading point={point} onClose={onClose} />
      {children}
    </View>
  );
}
