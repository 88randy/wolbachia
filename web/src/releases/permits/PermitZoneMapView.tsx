import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { MapBoundary } from "../../quadrants/geography/MapBoundary";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { InlineNotice } from "../../ui/InlineNotice";
import type { PolygonBody } from "./permit-geometry";
import type { PermitStatus } from "./permit-status";
import { PermitZoneLegend } from "./PermitZoneLegend";
import { useZoneMapSource } from "./use-zone-map-source";

const PermitZoneMap = lazy(() => import("./PermitZoneMap"));

/** The map of the zone; when it cannot run (no tiles, no WebGL2, tile or style error) a notice stays. */
export function PermitZoneMapView({
  polygon,
  status,
}: {
  polygon: PolygonBody;
  status: PermitStatus;
}) {
  const { t } = useTranslation();
  const { source, canDraw } = useZoneMapSource();
  const [failed, setFailed] = useState(false);
  const unavailable = <InlineNotice tone="info">{t("permits.zone.viewUnavailable")}</InlineNotice>;
  if (source === null || !canDraw || failed) return unavailable;
  return (
    <MapBoundary fallback={unavailable}>
      <Suspense fallback={<CardSkeleton />}>
        <PermitZoneMap
          source={source}
          polygon={polygon}
          status={status}
          onFailure={() => {
            setFailed(true);
          }}
        />
      </Suspense>
      <PermitZoneLegend status={status} />
    </MapBoundary>
  );
}
