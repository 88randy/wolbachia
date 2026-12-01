import { useEffect, useState } from "react";
import type { LngLatPair } from "../../maps/map-types.ts";
import { requestLocationPermission } from "../../system-settings/request-permission.ts";
import { locateDay } from "./locate-day.ts";
import { locationMessage } from "./location-presentation.ts";
import type { M06Model } from "./use-m-06.ts";
import { passiveMapLocationNotice } from "./day-map-location.ts";

function locateNotice(model: M06Model, noticeKind: string | null) {
  return noticeKind === null
    ? passiveMapLocationNotice({
        state: model.location,
        now: model.now,
        maxAccuracyM: model.state?.maxGpsAccuracyM ?? null,
      })
    : locationMessage({
        state: noticeKind === "denied" ? { kind: "denied" } : model.location,
        now: model.now,
        maxAccuracyM: model.state?.maxGpsAccuracyM ?? null,
      });
}

/** A tap follows the next shared fix once; ordinary updates never move a courier's chosen camera. */
export function useLocateDay(model: M06Model) {
  const [center, setCenter] = useState<LngLatPair | null>(null);
  const [isFollowing, setFollowing] = useState(false);
  const [noticeKind, setNoticeKind] = useState<string | null>(null);
  const [taps, setTaps] = useState(0);
  const location = model.location;
  useEffect(() => {
    if (!isFollowing || location.kind !== "granted") return;
    setCenter([location.fix.lng, location.fix.lat]);
    setFollowing(false);
    setNoticeKind(null);
  }, [isFollowing, location]);
  const onLocate = () => {
    setTaps((count) => count + 1);
    void locateDay({
      requestPermission: requestLocationPermission,
      location,
      retryLocation: model.retryLocation,
      onCenter: setCenter,
      onNotice: (kind) => {
        setNoticeKind(kind === "granted" ? null : kind);
        setFollowing(kind !== "granted" && kind !== "denied");
      },
    });
  };
  return { center, onLocate, taps, notice: locateNotice(model, noticeKind) };
}
