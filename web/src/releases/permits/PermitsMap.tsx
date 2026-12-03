import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { MapBoundary } from "../../quadrants/geography/MapBoundary";
import { InlineNotice } from "../../ui/InlineNotice";
import { Skeleton } from "../../ui/Skeleton";
import { asPolygon } from "./permit-geometry";
import { permitStatus } from "./permit-status";
import type { Permit } from "./permits-query";
import type { PermitZoneShape } from "./PermitsMapCanvas";
import { useZoneMapSource } from "./use-zone-map-source";

const Canvas = lazy(async () => ({
  default: (await import("./PermitsMapCanvas")).PermitsMapCanvas,
}));

function zonesOf(rows: readonly Permit[]): PermitZoneShape[] {
  return rows.flatMap((row) => {
    const polygon = asPolygon(row.current_version?.geometry);
    return polygon ? [{ code: row.code, polygon, status: permitStatus(row.blocked_by) }] : [];
  });
}

function MapBody({ zones }: { zones: readonly PermitZoneShape[] }) {
  const { t } = useTranslation();
  const { source, canDraw } = useZoneMapSource();
  const [failed, setFailed] = useState(false);
  const unavailable = (
    <div className="p-5">
      <InlineNotice tone="info">{t("permits.zone.viewUnavailable")}</InlineNotice>
    </div>
  );
  if (source === null || !canDraw || failed) return unavailable;
  return (
    <MapBoundary fallback={unavailable}>
      <div className="h-96">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Canvas
            zones={zones}
            source={source}
            onFailure={() => {
              setFailed(true);
            }}
          />
        </Suspense>
      </div>
      <p className="m-0 border-t border-line px-5 py-2 text-caption text-ink-2">
        {t("permits.zone.legendSolid")} · {t("permits.zone.legendDashed")}
      </p>
    </MapBoundary>
  );
}

/** W44 map: the official zones of the permits on this page; the table is the readable equivalent. */
export function PermitsMap({ rows }: { rows: readonly Permit[] }) {
  const { t } = useTranslation();
  const zones = zonesOf(rows);
  return (
    <Section title={t("permits.map.title")} description={t("permits.map.hint")} inset="flush">
      {zones.length === 0 ? (
        <p className="m-0 px-5 py-4 text-label text-ink-2">{t("permits.map.empty")}</p>
      ) : (
        <MapBody zones={zones} />
      )}
    </Section>
  );
}
