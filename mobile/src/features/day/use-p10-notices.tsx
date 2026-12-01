import { useSyncExternalStore } from "react";
import { View } from "react-native";
import { useServices } from "../../app/services-context.ts";
import { useT } from "../../i18n/I18nProvider.tsx";
import type { MapChromeNotices } from "../../maps/map-chrome-types.ts";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { TrackNoticeBanner } from "../track/TrackNoticeBanner.tsx";
import { DayMapLocationNotice } from "./DayMapLocationNotice.tsx";
import type { locationMessage } from "./location-presentation.ts";
import { RouteProblems } from "./RouteProblems.tsx";
import type { M06Model } from "./use-m-06.ts";

interface Input {
  readonly model: M06Model;
  /** What the map leaves out (other week, no location). */
  readonly notes: readonly string[];
  readonly locateNotice: ReturnType<typeof locationMessage> | null;
  readonly isOutside: boolean;
}

/** Every notice P10 used to stack above the map, counted for the pill and kept in full for its expansion. */
export function useP10Notices({ model, notes, locateNotice, isOutside }: Input): MapChromeNotices {
  const t = useT();
  const { track } = useServices();
  const { notice: trackNotice } = useSyncExternalStore(track.subscribe, track.getSnapshot);
  const failures = [model.errors.read, model.errors.refresh, model.errors.action].filter(
    (failure) => failure !== null,
  );
  const active = [
    ...failures.map((failure) => failure.key),
    ...(trackNotice === null ? [] : [trackNotice]),
    ...notes,
    ...(locateNotice === null ? [] : [locateNotice.key]),
    ...(isOutside ? ["outside"] : []),
  ];
  return {
    count: active.length,
    signature: active.join("|"),
    children: (
      <View className="gap-3">
        <RouteProblems model={model} />
        <TrackNoticeBanner />
        {notes.map((message) => (
          <InfoNotice key={message} tone="info" message={message} />
        ))}
        <DayMapLocationNotice notice={locateNotice} />
        {isOutside ? <InfoNotice tone="info" message={t("mobile.map.outsideQuadrant")} /> : null}
      </View>
    ),
  };
}
