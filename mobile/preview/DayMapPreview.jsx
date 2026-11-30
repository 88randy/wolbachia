import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { spacing } from "@wolbachia/tokens";
import { useT } from "../src/i18n/I18nProvider.tsx";
import { useTheme } from "../src/theme/ThemeProvider.tsx";
import { AppText } from "../src/ui/AppText.tsx";
import { MapFooter } from "../src/maps/MapFooter.tsx";
import { MapLegend } from "../src/maps/MapLegend.tsx";
import { MapMarkerContent } from "../src/maps/MapMarkerContent.tsx";
import { MapNextPoint } from "../src/maps/MapNextPoint.tsx";
import { MAP_ACTIONS, MAP_STATUSES } from "../src/maps/task-map-presentation.ts";

const styles = StyleSheet.create({
  root: { flex: 1 },
  overview: { flex: 1, padding: spacing[1], justifyContent: "center" },
  markers: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
});

function fixturePoints(t) {
  const actions = Object.values(MAP_ACTIONS);
  const statuses = Object.entries(MAP_STATUSES).filter(([status]) => status !== "unknown");
  return Array.from({ length: 34 }, (_, index) => {
    const action = actions[index % actions.length];
    const [status, state] = statuses[Math.floor(index / actions.length) % statuses.length];
    return {
      id: `fixture-${index}`,
      label: `OV-${String(index + 1).padStart(3, "0")}`,
      lat: 21,
      lng: -89.6,
      status,
      statusLabel: t(state.key),
      tone: state.tone,
      icon: state.icon,
      actionIcon: action.icon,
      actionLabel: t(action.key),
      dueDate: "2026-11-30",
      ovitrapCode: `TRAP-${String(index + 1).padStart(3, "0")}`,
      lastCaptureTime: "2026-11-30T18:30:00Z",
      lastCaptureResult: t("mobile.map.statusDone"),
      distanceM: 126,
      isStartable: true,
    };
  });
}

/** Actual map UI pieces over an explicitly synthetic grid; MapLibre never runs in the browser. */
export function DayMapPreview() {
  const t = useT();
  const { theme } = useTheme();
  const points = useMemo(() => fixturePoints(t), [t]);
  const [selectedId, select] = useState(points[0].id);
  return (
    <View style={[styles.root, { backgroundColor: theme.color.background }]}>
      <View style={styles.overview}>
        <AppText variant="caption" tone="secondary">
          Synthetic grid · 34 task fixtures · no native map
        </AppText>
        <View style={styles.markers}>
          {points.map((point) => (
            <MapMarkerContent
              key={point.id}
              point={point}
              isSelected={point.id === selectedId}
              hasLabel={false}
              onSelect={select}
            />
          ))}
        </View>
      </View>
      <MapLegend />
      <MapNextPoint points={points} selectedId={selectedId} onSelect={select} />
      <MapFooter
        point={points.find((point) => point.id === selectedId) ?? null}
        showDirections
        onClose={() => {
          select(null);
        }}
        onStart={() => undefined}
      />
    </View>
  );
}
