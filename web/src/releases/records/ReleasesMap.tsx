import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { readMapSource } from "../../quadrants/geography/map-source";
import { MapBoundary } from "../../quadrants/geography/MapBoundary";
import { InlineNotice } from "../../ui/InlineNotice";
import { Skeleton } from "../../ui/Skeleton";
import { releasePoint } from "./release-status";
import type { Release } from "./releases-query";
import type { ReleaseMarker } from "./ReleasesMapCanvas";

const Canvas = lazy(async () => ({
  default: (await import("./ReleasesMapCanvas")).ReleasesMapCanvas,
}));

function markersOf(rows: readonly Release[]): ReleaseMarker[] {
  return rows.flatMap((row) => {
    const point = releasePoint(row);
    return point ? [{ code: row.code, ...point }] : [];
  });
}

function MapBody({ markers }: { markers: readonly ReleaseMarker[] }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const source = readMapSource({
    VITE_MAP_TILES_URL: import.meta.env["VITE_MAP_TILES_URL"],
    VITE_MAP_ATTRIBUTION: import.meta.env["VITE_MAP_ATTRIBUTION"],
  });
  const unavailable = (
    <div className="p-5">
      <InlineNotice tone="info">{t("releases.detail.mapUnavailable")}</InlineNotice>
    </div>
  );
  if (failed || source === null || typeof WebGL2RenderingContext === "undefined")
    return unavailable;
  return (
    <MapBoundary fallback={unavailable}>
      <div className="h-96">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Canvas
            markers={markers}
            source={source}
            onFailure={() => {
              setFailed(true);
            }}
          />
        </Suspense>
      </div>
    </MapBoundary>
  );
}

/** W46 map: the release points of the rows on this page (the table is the readable equivalent). */
export function ReleasesMap({ rows }: { rows: readonly Release[] }) {
  const { t } = useTranslation();
  const markers = markersOf(rows);
  return (
    <Section title={t("releases.map.title")} description={t("releases.map.hint")} inset="flush">
      {markers.length === 0 ? (
        <p className="m-0 px-5 py-4 text-label text-ink-2">{t("releases.map.empty")}</p>
      ) : (
        <MapBody markers={markers} />
      )}
    </Section>
  );
}
