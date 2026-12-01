import { useMemo } from "react";
import { useLanguage } from "../i18n/use-language";
import { useMe } from "../session/use-me";
import { epiWeekRange } from "./epi-week";

/** Week bounds are organization-calendar dates, not instants in the viewer's time zone. */
export function useW53Week(week: string) {
  const language = useLanguage().language;
  const convention = useMe().organization?.epi_week ?? "iso";
  const range = epiWeekRange(week, convention);
  const format = useMemo(
    () => new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" }),
    [language],
  );
  const closingFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(language, {
        weekday: "long",
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }),
    [language],
  );
  return {
    range,
    dateRange: range === null ? week : format.formatRange(range.start, range.end),
    closingDate: range === null ? week : closingFormat.format(range.end),
  };
}
