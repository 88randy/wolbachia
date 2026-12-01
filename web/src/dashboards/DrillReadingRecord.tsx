import { Link } from "@tanstack/react-router";
import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useCan } from "../session/use-can";
import { Card } from "../ui/Card";
import { StatusPill } from "../ui/StatusPill";

interface RecordProps {
  reading: Schemas["Reading"];
  point: string;
  pointCode: string;
  week: string;
}
export function DrillReadingRecord({ reading, point, pointCode, week }: RecordProps) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const canReadCount = useCan()("egg_count.read");
  const bag = reading.bag_code;
  const bagLink =
    bag && canReadCount ? (
      <Link
        to="/dashboards/entomology/readings"
        search={{ week, point, code: bag }}
        className="inline-flex min-h-8 items-center text-action-strong underline"
      >
        {t("analytics.w53.viewBag", { code: bag })}
      </Link>
    ) : (
      t(bag ? "analytics.w53.permissionHint" : "analytics.w53.noBag")
    );
  return (
    <Card title={t("analytics.w53.readingTitle", { point: pointCode })}>
      <p>
        <time dateTime={reading.device_time}>{format(reading.device_time)}</time>
      </p>
      <StatusPill tone={reading.is_index_excluded ? "warning" : "neutral"}>
        {t(reading.is_index_excluded ? "analytics.w53.excludedReading" : "analytics.w53.includes")}
      </StatusPill>
      <p>{bagLink}</p>
    </Card>
  );
}
