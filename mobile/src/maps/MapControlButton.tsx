import { View } from "react-native";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { IconButton } from "../ui/IconButton.tsx";
import type { IconName } from "../ui/icon-paths.ts";
import { createMapCardStyles } from "./map-card-styles.ts";

/** A round floating control over the map: surface, border, 48 dp, accessible name. */
export function MapControlButton(props: {
  readonly icon: IconName;
  readonly label: string;
  readonly onPress: () => void;
}) {
  const styles = useStyles(createMapCardStyles);
  const { theme } = useTheme();
  return (
    <View style={styles.floatingButton}>
      <IconButton {...props} color={theme.color.actionStrong} />
    </View>
  );
}
