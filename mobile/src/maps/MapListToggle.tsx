import { Pressable } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { Icon } from "../ui/Icon.tsx";
import { PILL_HIT_SLOP, createMapPillButtonStyles } from "./map-chrome-styles.ts";

/** Round icon button that opens the route list: 32 dp visual, 44 dp touch target, accessible name. */
export function MapListToggle({ onPress }: { readonly onPress: () => void }) {
  const t = useT();
  const styles = useStyles(createMapPillButtonStyles);
  const { theme } = useTheme();
  return (
    <Pressable
      style={styles.round}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.map.viewList")}
      hitSlop={PILL_HIT_SLOP}
      onPress={onPress}
    >
      <Icon name="list" size={16} color={theme.color.actionStrong} />
    </Pressable>
  );
}
