import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { IconButton } from "../ui/IconButton.tsx";
import { MapLocateButton } from "./MapLocateButton.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";

interface Props {
  readonly onLocate?: () => void;
  readonly onLegend: () => void;
  readonly onNext?: () => void;
}

export function MapSheetControls({ onLocate, onLegend, onNext }: Props) {
  const styles = useStyles(createMapCardStyles),
    { theme } = useTheme(),
    t = useT();
  const nextProps = {
    icon: "navigation" as const,
    label: t("mobile.map.nextPoint"),
    color: theme.color.actionStrong,
  };
  const legendProps = {
    icon: "list" as const,
    label: t("mobile.map.legend"),
    color: theme.color.actionStrong,
  };
  return (
    <View style={styles.floatingControls}>
      {onNext ? (
        <View style={styles.floatingButton}>
          <IconButton {...nextProps} onPress={onNext} />
        </View>
      ) : null}
      {onLocate ? <MapLocateButton onLocate={onLocate} /> : null}
      <View style={styles.floatingButton}>
        <IconButton {...legendProps} onPress={onLegend} />
      </View>
    </View>
  );
}
