import { View } from "react-native";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { Badge } from "../ui/Badge.tsx";
import { MapPointMeta } from "./MapPointMeta.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";
import type { MapPoint } from "./map-types.ts";

export function MapPointSummary({ point }: { readonly point: MapPoint }) {
  const styles = useStyles(createMapCardStyles);
  return (
    <View style={styles.details}>
      <View style={styles.row}>
        {point.riskLabel ? <Badge tone="critical" icon="alert" label={point.riskLabel} /> : null}
        <Badge tone={point.tone} icon={point.icon} label={point.statusLabel} />
        {point.timingLabel ? (
          <Badge
            tone={point.timingTone ?? "warning"}
            icon={point.timingTone === "info" ? "calendar" : "clock"}
            label={point.timingLabel}
          />
        ) : null}
      </View>
      <MapPointMeta point={point} />
    </View>
  );
}
