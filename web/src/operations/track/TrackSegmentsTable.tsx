import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useFormatNumber } from "../../format/use-formatters";

type Segment = Schemas["TrackSegmentRead"];

function useSegmentColumns(): CardTableColumn<Segment>[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const number = useFormatNumber();
  const time = (at: string) => <time dateTime={at}>{format(at)}</time>;
  return [
    {
      id: "start",
      header: t("shift.track.segmentStart"),
      cell: (segment) => time(segment.started_at),
      fit: "nowrap",
    },
    {
      id: "end",
      header: t("shift.track.segmentEnd"),
      cell: (segment) => time(segment.ended_at),
      fit: "nowrap",
    },
    {
      id: "positions",
      header: t("shift.track.positions"),
      cell: (segment) => number(segment.positions.length),
      align: "end",
    },
  ];
}

/** The equivalent of the track map: one row per segment, in phone time. */
export function TrackSegmentsTable({ segments }: { segments: readonly Segment[] }) {
  const { t } = useTranslation();
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <CardTable
        label={t("shift.track.table")}
        rows={segments}
        rowKey={(segment) => segment.id}
        columns={useSegmentColumns()}
      />
    </div>
  );
}
