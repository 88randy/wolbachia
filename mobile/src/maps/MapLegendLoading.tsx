import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { Skeleton } from "../ui/Skeleton.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";

/** Match the summary and legend rows while the local day model loads. */
export function MapLegendLoading() {
  const styles = useStyles(createMapCardStyles);
  return (
    <View style={styles.details} accessibilityState={{ busy: true }}>
      <Skeleton />
      <Skeleton isShort />
      <Skeleton />
    </View>
  );
}
