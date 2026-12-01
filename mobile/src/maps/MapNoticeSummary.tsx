import { Info, TriangleAlert } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles, useTheme } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { MapNoticeDismiss } from "./MapNoticeDismiss.tsx";
import {
  PILL_HIT_SLOP,
  createMapNoticeStyles,
  createMapPillContentStyles,
} from "./map-chrome-styles.ts";

interface Props {
  readonly count: number;
  readonly tone: "info" | "warning";
  readonly onExpand: () => void;
  readonly onDismiss: () => void;
}

/** Collapsed notices: a count that expands on tap, and its own dismiss target. */
export function MapNoticeSummary({ count, tone, onExpand, onDismiss }: Props) {
  const t = useT();
  const styles = useStyles(createMapNoticeStyles);
  const button = useStyles(createMapPillContentStyles);
  const { theme } = useTheme();
  const Glyph = tone === "warning" ? TriangleAlert : Info;
  const label = t("mobile.map.notices", { count });
  return (
    <View style={[styles.pill, styles[tone]]}>
      <Pressable
        style={button.button}
        accessibilityRole="button"
        accessibilityLabel={`${label}. ${t("mobile.map.noticesExpand")}`}
        hitSlop={PILL_HIT_SLOP}
        onPress={onExpand}
      >
        <Glyph color={theme.color.status[tone].fg} size={16} accessible={false} />
        <AppText variant="captionStrong" style={button.text}>
          {label}
        </AppText>
      </Pressable>
      <MapNoticeDismiss onPress={onDismiss} />
    </View>
  );
}
