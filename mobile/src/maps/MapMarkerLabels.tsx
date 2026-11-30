import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { createMapPointStyles } from "./map-point-styles.ts";
import type { MapPoint } from "./map-types.ts";

export function MapMarkerLabels({ point }: { readonly point: MapPoint }) {
  const styles = useStyles(createMapPointStyles);
  const style = styles[`${point.tone}Text`];
  return (
    <>
      <AppText variant="captionStrong" style={style}>
        {point.label}
      </AppText>
      <AppText variant="caption" style={style}>
        {point.statusLabel}
      </AppText>
    </>
  );
}
