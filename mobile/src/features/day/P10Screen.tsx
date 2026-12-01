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
  const { model, t, tasks, points, zones, notes, popToRoot } = useP10Content();
  return (
    <ScreenScaffold
      tab="map"
      isScrollable={false}
      header={<AppHeader title={t("field.map.title")} onBack={null} />}
    >
      <MapRouteHeader completed={model.completed} total={model.total} onViewList={popToRoot} />
      <View className="gap-3 px-4 pt-3">
        <RouteProblems model={model} />
        <TrackNoticeBanner />
        {notes.map((message) => (
          <InfoNotice key={message} tone="info" message={message} />
        ))}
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
  // What the map leaves out, so its total never silently disagrees with Mi ruta's.
  const notes = [
    model.total > tasks.length
      ? t("field.map.otherWeek", { count: model.total - tasks.length })
      : null,
    tasks.length > points.length ? t("field.map.someWithoutLocation") : null,
  ].filter((message) => message !== null);
  return { model, t, tasks, points, zones, notes, popToRoot };
}
