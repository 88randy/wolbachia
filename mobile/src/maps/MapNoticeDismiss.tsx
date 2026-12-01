import { Pressable } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { Icon } from "../ui/Icon.tsx";
import { PILL_HIT_SLOP, createMapPillContentStyles } from "./map-chrome-styles.ts";

/** Small close glyph inside the notice pill; 44 dp to touch through the hit slop. */
export function MapNoticeDismiss({ onPress }: { readonly onPress: () => void }) {
  const t = useT();
  const styles = useStyles(createMapPillContentStyles);
  const { theme } = useTheme();
  return (
    <Pressable
      style={styles.dismiss}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.map.noticesDismiss")}
      hitSlop={PILL_HIT_SLOP}
      onPress={onPress}
    >
      <Icon name="close" size={16} color={theme.color.text.primary} />
    </Pressable>
  );
}
