import { useMemo } from "react";
import { View } from "react-native";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { useFieldZones } from "../../maps/use-field-zones.ts";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { TrackNoticeBanner } from "../track/TrackNoticeBanner.tsx";
import { toMapPoints, zonesOfTasks } from "./map-points.ts";
import { P10Map } from "./P10Map.tsx";
import { RouteProblems } from "./RouteProblems.tsx";
import { useM06 } from "./use-m-06.ts";
import { todayMapTasks } from "./today-map-tasks.ts";
import { MapRouteHeader } from "../../maps/MapRouteHeader.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";

function useTodayMapTasks(model: ReturnType<typeof useM06>) {
  return useMemo(
    () => todayMapTasks({ tasks: model.tasks, today: model.today, epiWeek: model.epiWeek }),
    [model.tasks, model.today, model.epiWeek],
  );
}

/** Day map: every point of the route with its state; tap one, then "Cómo llegar". No scrolling here. */
export function P10Screen() {
  const { model, t, tasks, points, zones, popToRoot } = useP10Content();
  return (
    <ScreenScaffold
      tab="map"
      isScrollable={false}
      header={<AppHeader title={t("field.map.title")} onBack={null} />}
    >
      <MapRouteHeader
        completed={tasks.filter((row) => row.completion === "complete").length}
        total={tasks.length}
        onViewList={popToRoot}
      />
      <View className="gap-3 px-4 pt-3">
        <RouteProblems model={model} />
        <TrackNoticeBanner />
        {tasks.length > points.length ? (
          <InfoNotice tone="info" message={t("field.map.someWithoutLocation")} />
        ) : null}
      </View>
      <P10Map
        model={model}
        points={points}
        zones={zones}
        isEmptyDay={model.state !== null && tasks.length === 0}
      />
    </ScreenScaffold>
  );
}

function useP10Content() {
  const model = useM06();
  const { popToRoot } = useNavigation();
  const t = useT();
  const locale = useLocale();
  const tasks = useTodayMapTasks(model);
  const points = useMemo(() => toMapPoints(tasks, t, locale), [tasks, t, locale]);
  const allZones = useFieldZones();
  const zones = useMemo(() => zonesOfTasks(allZones, tasks), [allZones, tasks]);
  return { model, t, tasks, points, zones, popToRoot };
}
