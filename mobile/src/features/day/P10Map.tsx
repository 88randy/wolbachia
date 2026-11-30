import { useMemo } from "react";
import { View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { MapView } from "../../maps/MapView.tsx";
import type { MapPoint, MapZone } from "../../maps/map-types.ts";
import { useOwnTrack } from "../track/use-own-track.ts";
import type { useM06 } from "./use-m-06.ts";
import { useStartTask } from "./use-start-task.ts";
import { useLocateDay } from "./use-locate-day.ts";
import { DayMapLocationNotice } from "./DayMapLocationNotice.tsx";

interface Props {
  readonly model: ReturnType<typeof useM06>;
  readonly points: readonly MapPoint[];
  readonly zones: readonly MapZone[];
  readonly isEmptyDay: boolean;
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
export function P10Map({ model, points, zones, isEmptyDay }: Props) {
  const actions = useTaskActions(model);
  const t = useT();
  const locate = useLocateDay(model);
  const track = useOwnTrack();
  const lines = useMemo(() => [track], [track]);
  return (
    <View className="flex-1">
      <DayMapLocationNotice notice={locate.notice} />
      <MapView
        {...actions}
        points={points}
        zones={zones}
        lines={lines}
        fitToPoints
        locate={locate}
        emptyMessage={isEmptyDay ? t("mobile.map.emptyDay") : undefined}
        selectedId={model.selected?.task.id ?? null}
      />
    </View>
  );
}
