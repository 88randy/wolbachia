import { radius, spacing } from "@wolbachia/tokens";
import type { Theme } from "@wolbachia/tokens";
import { StyleSheet, View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { IconButton } from "../ui/IconButton.tsx";

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    floating: {
      position: "absolute",
      right: spacing[2],
      top: spacing[2],
      borderRadius: radius.full,
      backgroundColor: theme.color.surface,
      borderWidth: 1,
      borderColor: theme.color.border.strong,
    },
  });

/** Existing location/permission flow is supplied by P10; this is only its accessible target. */
export function MapLocateButton({ onLocate }: { readonly onLocate: () => void }) {
  const styles = useStyles(createStyles);
  const { theme } = useTheme();
  const t = useT();
  return (
    <View style={styles.floating}>
      <IconButton
        icon="location"
        label={t("mobile.map.locate")}
        color={theme.color.actionStrong}
        onPress={onLocate}
      />
    </View>
  );
}
