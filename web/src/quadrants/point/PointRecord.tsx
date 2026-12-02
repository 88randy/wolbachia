import { StatusBadge } from "@/components/kit/StatusBadge";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RecordPage } from "../../components/kit/RecordPage";
import { Section } from "../../components/kit/Section";
import type { MapPlace } from "../../lab/trace/map-place";
import { PointBagsSection } from "./PointBagsSection";
import { PointDataSection } from "./PointDataSection";
import { PointHistorySection } from "./PointHistorySection";
import { PointMap } from "./PointMap";
import type { PointPageData } from "./use-point-page";

type Geometry = MapPlace["block"];
const geometryOf = (
  record: { current_version?: { geometry?: Geometry } | null } | null | undefined,
) => record?.current_version?.geometry ?? null;

function placeOf(data: PointPageData): MapPlace | null {
  const point = data.point.data;
  const location = point?.current_version?.location;
  if (!point || !location) return null;
  return {
    pointCode: point.code,
    point: location,
    capture: null,
    block: geometryOf(data.block.data),
    quadrant: geometryOf(data.quadrant.data),
    isCentered: true,
  };
}

function PointMapSection({ data }: { data: PointPageData }) {
  const { t } = useTranslation();
  const place = placeOf(data);
  if (!place) return null;
  return (
    <Section title={t("pointPage.map.title")} inset="flush">
      <PointMap place={place} />
    </Section>
  );
}

/**
 * Sampling point on the record template (read-only): the map and what happened in the main
 * column, its bags as related records, and the point's facts on the rail.
 */
export function PointRecord({ data, quadrantCode }: { data: PointPageData; quadrantCode: string }) {
  const { t } = useTranslation();
  const [showVoided, setShowVoided] = useState(false);
  const point = data.point.data;
  if (!point) return null;
  const isRetired = point.current_version?.is_retired ?? false;
  return (
    <RecordPage
      code={point.code}
      kind={t("discovery.typeOne.sampling_point")}
      subtitle={t("pointPage.subtitle", { block: point.block_code ?? "", quadrant: quadrantCode })}
      status={<StatusBadge domain="samplingPoint" state={isRetired ? "retired" : "active"} />}
      rail={<PointDataSection data={data} />}
      related={data.canSeeReadings && <PointBagsSection data={data} showVoided={showVoided} />}
    >
      <PointMapSection data={data} />
      {(data.canSeeTraps || data.canSeeReadings) && (
        <PointHistorySection data={data} showVoided={showVoided} onShowVoided={setShowVoided} />
      )}
    </RecordPage>
  );
}
