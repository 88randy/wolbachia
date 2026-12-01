import { useMemo } from "react";
import { View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { MapView } from "../../maps/MapView.tsx";
import type { MapPoint, MapZone } from "../../maps/map-types.ts";
import { useOwnTrack } from "../track/use-own-track.ts";
import type { useM06 } from "./use-m-06.ts";
import { useStartTask } from "./use-start-task.ts";
import { useLocateDay } from "./use-locate-day.ts";
import { useClearStaleSelection } from "./use-clear-stale-selection.ts";
import { useP10Chrome } from "./use-p10-notices.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { isOutsideMapZones } from "../../maps/map-contains-point.ts";
import { withRelativeMapDates } from "../../maps/map-relative-date.ts";

interface Props {
  readonly model: ReturnType<typeof useM06>;
  readonly points: readonly MapPoint[];
  readonly zones: readonly MapZone[];
  readonly isEmptyDay: boolean;
  /** What the map leaves out, already translated. */
  readonly notes: readonly string[];
}

function useTaskActions(model: ReturnType<typeof useM06>) {
  const start = useStartTask();
  const taskOf = (id: string) => model.tasks.find((candidate) => candidate.task.id === id)?.task;
  return {
    onStart: (id: string) => {
      const task = taskOf(id);
      if (task !== undefined) start(task);
    },
    onSelectPoint: (id: string) => {
      const task = taskOf(id);
      if (task !== undefined) void model.select(task);
    },
    onDeselect: () => {
      void model.clearSelection();
    },
  };
}

/** P10's map: route points, zones and the courier's own day track. */
export function P10Map({ model, points, zones, isEmptyDay, notes }: Props) {
  const actions = useTaskActions(model);
  useClearStaleSelection(model);
  const { locate, openRouteList, markedPoints, lines, emptyMessage, chrome } = useP10Presentation({
    model,
    points,
    zones,
    isEmptyDay,
    notes,
  });
  return (
    <View className="flex-1">
      <MapView
        {...actions}
        points={markedPoints}
        zones={zones}
        lines={lines}
        fitToPoints
        isLoading={model.state === null}
        locate={locate}
        emptyMessage={emptyMessage}
        selectedId={model.selected?.task.id ?? null}
        onViewList={openRouteList}
        initialFilter="pending"
        chrome={chrome}
      />
    </View>
  );
}

function useP10Presentation({ model, points, zones, isEmptyDay, notes }: Props) {
  const t = useT();
  const locate = useLocateDay(model);
  const track = useOwnTrack();
  const { push } = useNavigation();
  // Mi ruta (the list of the same day) opens on top of the map, so Back returns to it.
  const openRouteList = () => {
    push({ name: "day" });
  };
  const isOutside =
    model.location.kind === "granted" &&
    isOutsideMapZones([model.location.fix.lng, model.location.fix.lat], zones);
  const markedPoints = useMemo(
    () =>
      withRelativeMapDates(points, { today: model.today, t }).map((point) => ({
        ...point,
        isNext: point.id === model.nextTask?.task.id,
      })),
    [points, model.nextTask?.task.id, model.today, t],
  );
  const lines = useMemo(() => [track], [track]);
  const emptyMessage = isEmptyDay ? t("mobile.map.emptyDay") : undefined;
  const chrome = useP10Chrome({
    model,
    notes,
    locateNotice: locate.notice,
    isOutside,
    locateTaps: locate.taps,
  });
  return { locate, openRouteList, markedPoints, lines, emptyMessage, chrome };
}
