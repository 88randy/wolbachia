import { TriangleAlert } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { IconButton } from "../ui/IconButton.tsx";
import { createMapNoticeStyles } from "./map-chrome-styles.ts";

interface Props {
  readonly count: number;
  readonly onExpand: () => void;
  readonly onDismiss: () => void;
}

/** Collapsed notices: a count that expands on tap, and its own 48 dp dismiss target. */
export function MapNoticeSummary({ count, onExpand, onDismiss }: Props) {
  const t = useT();
  const styles = useStyles(createMapNoticeStyles);
  const { theme } = useTheme();
  const label = t("mobile.map.notices", { count });
  return (
    <View style={styles.pill}>
      <Pressable
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel={`${label}. ${t("mobile.map.noticesExpand")}`}
        onPress={onExpand}
      >
        <TriangleAlert color={theme.color.status.warning.fg} size={20} accessible={false} />
        <AppText variant="captionStrong" style={styles.text}>
          {label}
        </AppText>
      </Pressable>
      <IconButton
        icon="close"
        label={t("mobile.map.noticesDismiss")}
        color={theme.color.text.primary}
        onPress={onDismiss}
      />
    </View>
  );
}
