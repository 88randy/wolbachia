import { useMemo } from "react";
import { View } from "react-native";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { MapView } from "../../maps/MapView.tsx";
import type { MapPoint, MapZone } from "../../maps/map-types.ts";
import { useOwnTrack } from "../track/use-own-track.ts";
import type { useM06 } from "./use-m-06.ts";
import { useStartTask } from "./use-start-task.ts";
import { useLocateDay } from "./use-locate-day.ts";
import { DayMapLocationNotice } from "./DayMapLocationNotice.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { isOutsideMapZones } from "../../maps/map-contains-point.ts";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { withRelativeMapDates } from "../../maps/map-relative-date.ts";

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
  const { t, locate, popToRoot, isOutside, markedPoints, lines, emptyMessage } = useP10Presentation(
    {
      model,
      points,
      zones,
      isEmptyDay,
    },
  );
  return (
    <View className="flex-1">
      <DayMapLocationNotice notice={locate.notice} />
      {isOutside ? <InfoNotice tone="info" message={t("mobile.map.outsideQuadrant")} /> : null}
      <MapView
        {...actions}
        points={markedPoints}
        zones={zones}
        lines={lines}
        fitToPoints
        locate={locate}
        emptyMessage={emptyMessage}
        selectedId={model.selected?.task.id ?? null}
        onViewList={popToRoot}
      />
    </View>
  );
}

function useP10Presentation({ model, points, zones, isEmptyDay }: Props) {
  const t = useT();
  const locale = useLocale();
  const locate = useLocateDay(model);
  const track = useOwnTrack();
  const { popToRoot } = useNavigation();
  const isOutside =
    model.location.kind === "granted" &&
    isOutsideMapZones([model.location.fix.lng, model.location.fix.lat], zones);
  const markedPoints = useMemo(
    () =>
      withRelativeMapDates(points, { today: model.today, locale }).map((point) => ({
        ...point,
        isNext: point.id === model.nextTask?.task.id,
      })),
    [points, model.nextTask?.task.id, model.today, locale],
  );
  const lines = useMemo(() => [track], [track]);
  const emptyMessage =
    model.state === null
      ? t("mobile.map.loading")
      : isEmptyDay
        ? t("mobile.map.emptyDay")
        : undefined;
  return { t, locate, popToRoot, isOutside, markedPoints, lines, emptyMessage };
}
