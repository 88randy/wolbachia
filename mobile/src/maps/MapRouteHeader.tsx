import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { createMapHeaderStyles } from "./map-header-styles.ts";
import { MapViewToggle } from "./MapViewToggle.tsx";

interface Props {
  readonly completed: number;
  readonly total: number;
  readonly onViewList: () => void;
}

/** S05 summary and segmented navigation precede the map in reading order. */
export function MapRouteHeader({ completed, total, onViewList }: Props) {
  const t = useT();
  const styles = useStyles(createMapHeaderStyles);
  return (
    <View style={styles.header}>
      <AppText
        variant="bodyStrong"
        style={styles.progress}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: total, now: completed }}
      >
        {t("field.day.progress", { completed, total })}
      </AppText>
      <View style={styles.viewToggle}>
        <MapViewToggle onViewList={onViewList} />
      </View>
    </View>
  );
}
