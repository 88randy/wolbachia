import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { LazyGeographyMap } from "../../quadrants/geography/LazyGeographyMap";
import { Section } from "../../components/kit/Section";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { EmptyState } from "../../ui/EmptyState";
import { ErrorState } from "../../ui/ErrorState";
import { InlineNotice } from "../../ui/InlineNotice";
import { trackLines } from "./track-model";
import { useShiftTrack } from "./track-queries";
import { TrackSegmentsTable } from "./TrackSegmentsTable";

const NO_AREAS = [] as const;

/** W29: the shift's track on the map plus its equivalent table. Rendered only with `courier_track.read`. */
export function ShiftTrackCard({ shiftId }: { shiftId: string }) {
  const { query } = useShiftTrack(shiftId);
  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />;
  // A reused card never shows another shift's track while this one loads (kept-previous data).
  if (!query.data || query.isPlaceholderData) return <CardSkeleton />;
  return <ShiftTrack track={query.data} />;
}

function ShiftTrack({ track }: { track: Schemas["ShiftTrack"] }) {
  const { t } = useTranslation();
  const { segments, pending_review_count: inReview } = track;
  return (
    <Section title={t("shift.track.title")} inset="flush">
      {inReview > 0 && (
        <div className="px-6 pt-4">
          <InlineNotice tone="warning">
            {t("shift.track.inReview", { count: inReview })}
          </InlineNotice>
        </div>
      )}
      {segments.length === 0 ? (
        <EmptyState kind="noData" message={t("shift.track.empty")} />
      ) : (
        <>
          <LazyGeographyMap quadrants={NO_AREAS} track={trackLines(segments)} size="viewport" />
          <div className="p-6">
            <TrackSegmentsTable segments={segments} />
          </div>
        </>
      )}
    </Section>
  );
}
