import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { IconButton } from "../ui/IconButton.tsx";
import { createMapChromeStyles } from "./map-chrome-styles.ts";

/** Round icon button that returns to the list view; 48 dp with an accessible name. */
export function MapListToggle({ onPress }: { readonly onPress: () => void }) {
  const t = useT();
  const styles = useStyles(createMapChromeStyles);
  const { theme } = useTheme();
  return (
    <View style={styles.round}>
      <IconButton
        icon="list"
        label={t("mobile.map.viewList")}
        color={theme.color.actionStrong}
        onPress={onPress}
      />
    </View>
  );
}
