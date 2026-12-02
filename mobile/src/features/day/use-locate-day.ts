import { useEffect, useMemo, useState } from "react";
import { useServices } from "../../app/services-context.ts";
import type { LngLatPair } from "../../maps/map-types.ts";
import { requestLocationPermission } from "../../system-settings/request-permission.ts";
import { createForegroundGps } from "../ovitrap-lifecycle/create-foreground-gps.ts";
import { locateDay } from "./locate-day.ts";
import type { LocateNotice } from "./locate-day.ts";
import { locationMessage } from "./location-presentation.ts";
import type { M06Model } from "./use-m-06.ts";
import { passiveMapLocationNotice } from "./day-map-location.ts";

function locateNotice(model: M06Model, kind: LocateNotice | null) {
  const maxAccuracyM = model.state?.maxGpsAccuracyM ?? null;
  return kind === null
    ? passiveMapLocationNotice({ state: model.location, now: model.now, maxAccuracyM })
    : locationMessage({ state: { kind }, now: model.now, maxAccuracyM });
}

/**
 * The captures' foreground reader, cancelled when the screen goes away. It reads the ungated
 * source: `day.location` starts nothing without an open shift, so every tap ended in noFix (#436).
 */
function useForegroundGps() {
  const { day } = useServices();
  const gps = useMemo(() => createForegroundGps(day.locateSource), [day]);
  useEffect(() => gps.cancel, [gps]);
  return gps;
}

/** A tap reads a fresh fix the way captures do and eases to it; ordinary updates never move the camera. */
export function useLocateDay(model: M06Model) {
  const gps = useForegroundGps();
  const [center, setCenter] = useState<LngLatPair | null>(null);
  const [noticeKind, setNoticeKind] = useState<LocateNotice | null>(null);
  const [taps, setTaps] = useState(0);
  const onLocate = () => {
    setTaps((count) => count + 1);
    void locateDay({
      requestPermission: requestLocationPermission,
      locate: async () => (await gps.locate()) ?? null,
      onCenter: setCenter,
      onNotice: setNoticeKind,
    });
  };
  return { center, onLocate, taps, notice: locateNotice(model, noticeKind) };
}
