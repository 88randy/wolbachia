import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import { useFormatDateTime } from "../format/use-format-date-time";
import { HolidayDatesTable } from "./HolidayDatesTable";
import type { HolidayRow } from "./HolidayDatesTable";

interface HolidayYearSectionProps {
  year: number;
  /** The in-force revision and when it was saved, or null when the year has none. */
  version: { revision: number; created_at: string } | null;
  rows: readonly HolidayRow[];
  actions?: ReactNode;
}

/** One year card: its dates, and which revision is in force since when. */
export function HolidayYearSection({ year, version, rows, actions }: HolidayYearSectionProps) {
  const { t } = useTranslation();
  const formatInstant = useFormatDateTime();
  return (
    <Section
      title={String(year)}
      description={
        version === null
          ? t("holidays.year.noRevision")
          : t("holidays.year.revision", {
              revision: version.revision,
              since: formatInstant(version.created_at),
            })
      }
      actions={actions}
      inset="flush"
    >
      <HolidayDatesTable label={t("holidays.year.tableLabel", { year })} rows={rows} />
    </Section>
  );
}
