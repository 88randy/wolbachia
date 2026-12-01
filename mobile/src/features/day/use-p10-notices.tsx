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
  /** Locate taps while a location notice is showing; 0 otherwise. */
  readonly reveal: number;
}

/** Every notice P10 used to stack above the map, counted for the pill and kept in full for its expansion. */
export function useP10Notices(input: Input): MapChromeNotices {
  const { model, notes, locateNotice, isOutside } = input;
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
    tone: noticeTone({
      hasFailure: failures.length > 0,
      trackNotice,
      hasLocate: locateNotice !== null,
    }),
    signature: active.join("|"),
    reveal: input.reveal,
    children: <P10NoticeBody {...input} />,
  };
}

/** Warning only for real warnings (a failed step, the ended day, a location problem). */
function noticeTone(input: {
  readonly hasFailure: boolean;
  readonly trackNotice: string | null;
  readonly hasLocate: boolean;
}) {
  return input.hasFailure || input.trackNotice === "dayEnded" || input.hasLocate
    ? "warning"
    : "info";
}

/** The full text of every notice, with the retry and settings actions they carry. */
function P10NoticeBody({ model, notes, locateNotice, isOutside }: Input) {
  const t = useT();
  return (
    <View className="gap-3">
      <RouteProblems model={model} />
      <TrackNoticeBanner />
      {notes.map((message) => (
        <InfoNotice key={message} tone="info" message={message} />
      ))}
      <DayMapLocationNotice notice={locateNotice} />
      {isOutside ? <InfoNotice tone="info" message={t("mobile.map.outsideQuadrant")} /> : null}
    </View>
  );
}

/** What P10 floats over the map: Mi ruta's progress and every notice in the pill. */
export function useP10Chrome(input: Omit<Input, "reveal"> & { readonly locateTaps: number }) {
  const reveal = input.locateNotice === null ? 0 : input.locateTaps;
  const notices = useP10Notices({ ...input, reveal });
  return { completed: input.model.completed, total: input.model.total, notices };
}
