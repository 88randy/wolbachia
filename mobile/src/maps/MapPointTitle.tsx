import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { IconButton } from "../ui/IconButton.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";
import type { MapPoint } from "./map-types.ts";

interface Props {
  readonly point: MapPoint;
  readonly onClose?: () => void;
}

export function MapPointTitle({ point, onClose }: Props) {
  const styles = useStyles(createMapCardStyles);
  const { theme } = useTheme();
  const t = useT();
  const summary = [point.label, point.actionLabel, point.statusLabel].filter(Boolean).join(", ");
  return (
    <View style={styles.heading}>
      <AppText
        variant="h2"
        isMonospace
        style={styles.title}
        accessibilityLiveRegion="polite"
        accessibilityLabel={summary}
      >
        {point.label}
      </AppText>
      {onClose ? (
        <IconButton
          icon="close"
          label={t("mobile.map.closePoint")}
          color={theme.color.actionStrong}
          onPress={onClose}
        />
      ) : null}
    </View>
  );
}
