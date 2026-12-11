import { View } from "react-native";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { Badge } from "../../ui/Badge.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { kitShadow } from "../../ui/kit-styles.ts";
import { distanceMessage } from "./format-distance.ts";
import type { DayTask } from "./domain.ts";
import { displayPointCode } from "./point-code.ts";
import { ACTION_KEYS, markerState } from "./presentation.ts";
import { timingMessage } from "./task-timing.ts";
import { RouteActions } from "./RouteActions.tsx";

interface Props {
  readonly row: DayTask;
  readonly isActing: boolean;
  readonly navigationFailed: boolean;
  readonly onDirections: () => void;
  readonly onStart: () => void;
}

function RouteBadges({
  row,
  distance,
}: {
  readonly row: DayTask;
  readonly distance: ReturnType<typeof distanceMessage> | null;
}) {
  const t = useT();
  const locale = useLocale();
  const state = markerState(row, locale);
  return (
    <View className="gap-2">
      <AppText variant="h2">
        {t("field.day.point", { code: displayPointCode(row.task.point_code) })}
      </AppText>
      <View className="items-start">
        <Badge tone={state.tone} icon={state.icon} label={t(state.key, state.params)} />
      </View>
      <View className="gap-1">
        <AppText variant="bodyStrong" tone="secondary">
          {t(ACTION_KEYS[row.task.action])}
        </AppText>
        {distance === null ? null : (
          <AppText tone="secondary">{t(distance.key, distance.params)}</AppText>
        )}
      </View>
    </View>
  );
}

/** One point of the route: what to do, its state, how far it is, and the two things you can do. */
export function RouteCard({ row, isActing, navigationFailed, onDirections, onStart }: Props) {
  const t = useT();
  const locale = useLocale();
  const distance = row.distanceM === null ? null : distanceMessage(row.distanceM, locale);
  const state = markerState(row, locale);
  const timing = timingMessage(row, locale);
  return (
    <View className="gap-3 rounded-card border border-line bg-surface p-4" style={kitShadow.card}>
      <RouteBadges row={row} distance={distance} />
      {row.task.risk === "high" ? (
        <Badge tone="critical" icon="alert" label={t("mobile.day.highRisk")} />
      ) : null}
      {row.task.reference ? <AppText tone="secondary">{row.task.reference}</AppText> : null}
      {timing && timing.key !== state.key ? (
        <Badge tone="warning" icon="clock" label={t(timing.key, timing.params)} />
      ) : null}
      <RouteActions row={row} isActing={isActing} onDirections={onDirections} onStart={onStart} />
      {navigationFailed ? <InfoNotice tone="warning" message={t("field.day.noMapsApp")} /> : null}
    </View>
  );
}
