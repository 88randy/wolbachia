import { View } from "react-native";
import { MapView } from "../../maps/MapView.tsx";
import { Skeleton } from "../../ui/Skeleton.tsx";
import { CalendarMapNotice } from "./CalendarMapNotice.tsx";
import type { CalendarMapModel } from "./use-calendar-map.ts";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { useT } from "../../i18n/I18nProvider.tsx";
import { MapViewToggle } from "../../maps/MapViewToggle.tsx";

/** The map is mounted only after the chosen day's owner-scoped local facts have loaded. */
export function CalendarMapContent({ model }: { readonly model: CalendarMapModel }) {
  const { goBack } = useNavigation();
  const t = useT();
  if (model.view === null) return model.hasError ? null : <Skeleton />;
  if (!model.isKept) return <CalendarMapNotice message="mobile.map.dayNotKept" />;
  if (!model.view.isHistoryAvailable)
    return <CalendarMapNotice message="mobile.history.unavailable" />;
  if (model.lines === null) return <Skeleton />;
  return (
    <View className="flex-1">
      <MapViewToggle onViewList={goBack} />
      <MapView
        points={model.points}
        lines={model.lines}
        selectedId={model.selectedId}
        onSelectPoint={model.select}
        onDeselect={model.deselect}
        showDirections={false}
        emptyMessage={t("mobile.map.noWorkedPoints")}
        onViewList={goBack}
      />
    </View>
  );
}
