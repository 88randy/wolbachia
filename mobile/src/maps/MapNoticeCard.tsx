import type { ReactNode } from "react";
import { View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppScrollView } from "../ui/AppScrollView.tsx";
import { Button } from "../ui/Button.tsx";
import { createMapNoticeCardStyles } from "./map-chrome-styles.ts";

/** Expanded notices: the full text and actions, scrollable at large text, with a way back. */
export function MapNoticeCard({
  children,
  onCollapse,
}: {
  readonly children: ReactNode;
  readonly onCollapse: () => void;
}) {
  const t = useT();
  const styles = useStyles(createMapNoticeCardStyles);
  return (
    <View style={styles.card}>
      <AppScrollView style={styles.body}>{children}</AppScrollView>
      <Button
        variant="text"
        icon="close"
        label={t("mobile.map.noticesCollapse")}
        onPress={onCollapse}
      />
    </View>
  );
}
