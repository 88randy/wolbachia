import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../format/use-format-date-time";
import { Card } from "../ui/Card";
import { StatusPill } from "../ui/StatusPill";
import { DrillBagLink } from "./DrillBagLink";

interface RecordProps {
  reading: Schemas["Reading"];
  point: string;
  pointCode: string;
  week: string;
}
export function DrillReadingRecord({ reading, point, pointCode, week }: RecordProps) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return (
    <Card title={t("analytics.w53.readingTitle", { point: pointCode })}>
      <p>
        <time dateTime={reading.device_time}>{format(reading.device_time)}</time>
      </p>
      <StatusPill tone={reading.is_index_excluded ? "warning" : "neutral"}>
        {t(reading.is_index_excluded ? "analytics.w53.excludedReading" : "analytics.w53.includes")}
      </StatusPill>
      <p>
        <DrillBagLink {...{ reading, point, pointCode, week }} />
      </p>
    </Card>
  );
}
