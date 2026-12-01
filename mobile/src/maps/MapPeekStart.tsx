import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { Button } from "../ui/Button.tsx";
import { createMapPeekStyles } from "./map-chrome-styles.ts";

/** Start without opening the sheet: the courier's main action stays one tap away. */
export function MapPeekStart({ onPress }: { readonly onPress: () => void }) {
  const t = useT();
  const styles = useStyles(createMapPeekStyles);
  return (
    <View style={styles.action}>
      <Button label={t("field.day.start")} onPress={onPress} />
    </View>
  );
}
