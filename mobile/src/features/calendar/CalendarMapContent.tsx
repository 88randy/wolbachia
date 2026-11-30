import { View } from "react-native";
import { MapView } from "../../maps/MapView.tsx";
import { Skeleton } from "../../ui/Skeleton.tsx";
import { CalendarMapNotice } from "./CalendarMapNotice.tsx";
import type { CalendarMapModel } from "./use-calendar-map.ts";

/** The map is mounted only after the chosen day's owner-scoped local facts have loaded. */
export function CalendarMapContent({ model }: { readonly model: CalendarMapModel }) {
  if (model.view === null) return model.hasError ? null : <Skeleton />;
  if (!model.isKept) return <CalendarMapNotice message="mobile.map.dayNotKept" />;
  if (!model.view.isHistoryAvailable)
    return <CalendarMapNotice message="mobile.history.unavailable" />;
  if (model.lines === null) return <Skeleton />;
  return (
    <View className="flex-1">
      {model.points.length === 0 ? <CalendarMapNotice message="mobile.map.noWorkedPoints" /> : null}
      <MapView
        points={model.points}
        lines={model.lines}
        selectedId={model.selectedId}
        onSelectPoint={model.select}
        onDeselect={model.deselect}
        showDirections={false}
      />
    </View>
  );
}
