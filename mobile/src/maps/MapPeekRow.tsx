import { Pressable, View } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { Badge } from "../ui/Badge.tsx";
import { MapPeekStart } from "./MapPeekStart.tsx";
import { createMapPeekStyles } from "./map-chrome-styles.ts";
import type { MapPoint } from "./map-types.ts";

interface Props {
  readonly point: MapPoint;
  /** True when the courier picked the point; otherwise it is the next task of the day. */
  readonly isSelected: boolean;
  readonly onOpen: (id: string) => void;
  readonly onStart?: (id: string) => void;
}

/** The sheet rests on one row: which point, its status, and the Start action. */
export function MapPeekRow({ point, isSelected, onOpen, onStart }: Props) {
  const t = useT();
  const styles = useStyles(createMapPeekStyles);
  const title = isSelected ? point.label : t("mobile.map.peekNext", { point: point.label });
  return (
    <View style={styles.row}>
      <Pressable
        style={styles.text}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${point.statusLabel}`}
        accessibilityHint={t("mobile.map.sheetExpand")}
        onPress={() => {
          onOpen(point.id);
        }}
      >
        <AppText variant="bodyStrong" isMonospace>
          {title}
        </AppText>
        <Badge tone={point.tone} icon={point.icon} label={point.statusLabel} />
      </Pressable>
      {onStart && point.isStartable !== false ? (
        <MapPeekStart
          onPress={() => {
            onStart(point.id);
          }}
        />
      ) : null}
    </View>
  );
}
