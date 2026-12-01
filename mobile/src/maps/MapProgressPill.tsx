import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { View } from "react-native";
import { AppText } from "../ui/AppText.tsx";
import { createMapChromeStyles } from "./map-chrome-styles.ts";

interface Props {
  readonly completed: number;
  readonly total: number;
}

/** "1/34": the same total as Mi ruta; TalkBack reads the full sentence. */
export function MapProgressPill({ completed, total }: Props) {
  const t = useT();
  const styles = useStyles(createMapChromeStyles);
  return (
    <View
      style={styles.pill}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("field.day.progress", { completed, total })}
      accessibilityValue={{ min: 0, max: total, now: completed }}
    >
      <AppText variant="bodyStrong" isMonospace>
        {t("mobile.map.progressShort", { completed, total })}
      </AppText>
    </View>
  );
}
