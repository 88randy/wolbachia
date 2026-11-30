import { View } from "react-native";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Badge } from "../ui/Badge.tsx";
import { Icon } from "../ui/Icon.tsx";
import { MapPointTitle } from "./MapPointTitle.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";
import type { MapPoint } from "./map-types.ts";

/** Keep controls separate from the live summary so TalkBack can reach every action. */
export function MapPointHeading({
  point,
  onClose,
}: {
  readonly point: MapPoint;
  readonly onClose?: () => void;
}) {
  const styles = useStyles(createMapCardStyles);
  const { theme } = useTheme();
  return (
    <View>
      <MapPointTitle point={point} onClose={onClose} />
      <View style={styles.action}>
        {point.actionIcon ? (
          <Icon name={point.actionIcon} color={theme.color.text.primary} />
        ) : null}
        {point.actionLabel ? <AppText variant="bodyStrong">{point.actionLabel}</AppText> : null}
      </View>
      <Badge tone={point.tone} icon={point.icon} label={point.statusLabel} />
    </View>
  );
}
