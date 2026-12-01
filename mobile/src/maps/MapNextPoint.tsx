import { Pressable } from "react-native";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStyles } from "../theme/ThemeProvider.tsx";
import { AppText } from "../ui/AppText.tsx";
import { createMapCardStyles } from "./map-card-styles.ts";
import type { MapPoint } from "./map-types.ts";

interface Props {
  readonly points: readonly MapPoint[];
  readonly selectedId: string | null;
  readonly onSelect?: (id: string) => void;
}

/** Co-located identities remain reachable without a map gesture. */
export function MapNextPoint({ points, selectedId, onSelect }: Props) {
  const t = useT(),
    styles = useStyles(createMapCardStyles);
  if (points.length === 0 || !onSelect) return null;
  const index = points.findIndex((point) => point.id === selectedId);
  const next =
    selectedId === null
      ? (points.find((point) => point.isNext) ?? points[0])
      : points[(index + 1) % points.length];
  return (
    <Pressable
      style={styles.nextPoint}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.map.nextPoint")}
      onPress={() => {
        if (next) onSelect(next.id);
      }}
    >
      <AppText variant="captionStrong">{t("mobile.map.nextPoint")}</AppText>
      <AppText variant="caption" isMonospace>
        {[next?.label, next?.actionLabel].filter(Boolean).join(" · ")}
      </AppText>
    </Pressable>
  );
}
