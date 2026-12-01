import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { spacing } from "@wolbachia/tokens";
import { useT } from "../src/i18n/I18nProvider.tsx";
import { useTheme } from "../src/theme/ThemeProvider.tsx";
import { AppText } from "../src/ui/AppText.tsx";
import { MapView } from "../src/maps/MapView.tsx";
import { MapRouteHeader } from "../src/maps/MapRouteHeader.tsx";
import { MAP_ACTIONS, MAP_STATUSES } from "../src/maps/task-map-presentation.ts";

const styles = StyleSheet.create({
  root: { flex: 1 },
  heading: { padding: spacing[2], gap: spacing[0.5] },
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
      distanceM: [160, 1200, 1014491][index % 3],
      isStartable: index !== 5 && ["pending", "inProgress", "rejected"].includes(status),
      isPending: status === "pending",
      isNext: index === 0,
      blockLabel: "Mz 0123",
      riskLabel: index % 3 === 0 ? t("mobile.day.highRisk") : undefined,
      timingLabel: index === 5 ? t("mobile.calendar.statusScheduled") : undefined,
      timingTone: index === 5 ? "info" : undefined,
    };
  });
}

/** Actual map UI pieces over an explicitly synthetic grid; MapLibre never runs in the browser. */
export function DayMapPreview() {
  const t = useT();
  const { theme } = useTheme();
  const query = new URLSearchParams(window.location.search);
  const isEmpty = query.has("empty") || query.has("loading");
  const points = useMemo(() => (isEmpty ? [] : fixturePoints(t)), [t, isEmpty]);
  const [selectedId, select] = useState(null);
  return (
    <View style={[styles.root, { backgroundColor: theme.color.background }]}>
      <View style={styles.heading}>
        <AppText variant="h2">{t("field.map.title")}</AppText>
        <AppText variant="caption" tone="secondary">
          Synthetic grid · 34 task fixtures · no native map
        </AppText>
      </View>
      <MapRouteHeader
        completed={isEmpty ? 0 : 12}
        total={points.length}
        onViewList={() => undefined}
      />
      <MapView
        isLoading={query.has("loading")}
        points={points}
        zones={[]}
        lines={[]}
        selectedId={selectedId}
        onSelectPoint={select}
        showDirections
        fitToPoints
        emptyMessage={isEmpty ? t("mobile.map.emptyDay") : undefined}
        onDeselect={() => {
          select(null);
        }}
        onStart={() => undefined}
        onViewList={() => undefined}
        locate={{ center: null, onLocate: () => undefined }}
      />
    </View>
  );
}
