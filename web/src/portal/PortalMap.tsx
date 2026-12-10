import { useParams } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChartSection } from "@/components/kit/ChartSection";
import { readMapSource } from "../quadrants/geography/map-source";
import { EmptyState } from "../ui/EmptyState";
import { InlineNotice } from "../ui/InlineNotice";
import { PortalHero } from "./PortalHero";
import { PortalMapLegend } from "./PortalMapLegend";
import { PortalError, PortalLoading, PortalMissing } from "./PortalStates";
import { isPortalMissing, usePortalMap } from "./portal-data";
import type { Zone } from "./portal-data";
import { usePortalZoneTable } from "./use-portal-tables";

const Canvas = lazy(async () => ({ default: (await import("./PortalMapCanvas")).PortalMapCanvas }));

function MapDrawing({ zones }: { zones: readonly Zone[] }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const source = readMapSource({
    VITE_MAP_TILES_URL: import.meta.env["VITE_MAP_TILES_URL"],
    VITE_MAP_ATTRIBUTION: import.meta.env["VITE_MAP_ATTRIBUTION"],
  });
  if (source === null || failed || typeof WebGL2RenderingContext === "undefined")
    return <InlineNotice tone="info">{t("portal.map.unavailable")}</InlineNotice>;
  return (
    <Suspense fallback={<PortalLoading />}>
      <Canvas
        zones={zones}
        source={source}
        onFailure={() => {
          setFailed(true);
        }}
      />
    </Suspense>
  );
}

function MapSection({ zones }: { zones: readonly Zone[] }) {
  const { t } = useTranslation();
  const table = usePortalZoneTable(zones);
  return (
    <ChartSection
      title={t("portal.map.title")}
      chart={
        zones.length > 0 && (
          <>
            <PortalMapLegend />
            <MapDrawing zones={zones} />
          </>
        )
      }
      table={{ ...table, title: t("portal.map.tableTitle"), defaultOpen: true }}
    >
      {zones.length === 0 && <EmptyState kind="noData" message={t("portal.map.empty")} />}
    </ChartSection>
  );
}

/** W70: the quadrant polygons with how many releases each has; color and pattern, plus a table. */
export function PortalMap() {
  const { t } = useTranslation();
  const { orgSlug } = useParams({ strict: false });
  const query = usePortalMap(orgSlug ?? "");
  if (query.isPending) return <PortalLoading />;
  if (query.isError)
    return isPortalMissing(query.error) ? (
      <PortalMissing title={t("portal.state.sectionOff")} />
    ) : (
      <PortalError onRetry={() => void query.refetch()} />
    );
  return (
    <div className="flex flex-col gap-6">
      <PortalHero
        cutoff={query.data.cutoff}
        period={query.data.period}
        title={t("portal.map.title")}
        lead={t("portal.map.lead")}
      />
      <MapSection zones={query.data.zones} />
    </div>
  );
}
