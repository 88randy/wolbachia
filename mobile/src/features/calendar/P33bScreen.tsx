import type { FeatureScreenProps } from "../../navigation/screen-registry.ts";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { CalendarMapContent } from "./CalendarMapContent.tsx";
import { CalendarMapNotice } from "./CalendarMapNotice.tsx";
import { useCalendarMap } from "./use-calendar-map.ts";

/**
 * P33b: retained worked points and track lines, with the shared point card under the map.
 * P29's scope and current owner/session fence applies before any capture fact is displayed.
 */
export function P33bScreen({ route }: FeatureScreenProps<"calendarTrack">) {
  const model = useCalendarMap(route.date);
  return (
    <ScreenScaffold isScrollable={false} header={<AppHeader title={model.title} />}>
      {model.hasError ? (
        <CalendarMapNotice
          message="mobile.calendar.readFailed"
          onRetry={() => void model.retry()}
        />
      ) : null}
      <CalendarMapContent model={model} />
    </ScreenScaffold>
  );
}
