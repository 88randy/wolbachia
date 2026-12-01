import { useMemo } from "react";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { useFieldZones } from "../../maps/use-field-zones.ts";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { toMapPoints, zonesOfTasks } from "./map-points.ts";
import { P10Map } from "./P10Map.tsx";
import { useM06 } from "./use-m-06.ts";
import { todayMapTasks } from "./today-map-tasks.ts";

function useTodayMapTasks(model: ReturnType<typeof useM06>) {
  return useMemo(
    () => todayMapTasks({ tasks: model.tasks, today: model.today, epiWeek: model.epiWeek }),
    [model.tasks, model.today, model.epiWeek],
  );
}

/** Day map (#436): full-screen map; progress, filter, list and notices float over it. No scrolling. */
export function P10Screen() {
  const { model, tasks, points, zones, notes } = useP10Content();
  return (
    <ScreenScaffold tab="map" isScrollable={false} header={null}>
      <P10Map
        model={model}
        points={points}
        zones={zones}
        notes={notes}
        isEmptyDay={model.state !== null && tasks.length === 0}
      />
    </ScreenScaffold>
  );
}

function useP10Content() {
  const model = useM06();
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
  return { model, tasks, points, zones, notes };
}
