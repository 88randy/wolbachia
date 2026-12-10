import { useTranslation } from "react-i18next";
import { useFormatCalendarDate } from "../format/use-formatters";
import type { PortalPeriodData } from "./portal-data";
import { PERIOD_LABEL } from "./portal-labels";

/** The window a figure covers, in words: the dates when the API gives them, else its kind. */
export function usePortalPeriodText() {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  return (period: PortalPeriodData): string =>
    period.from !== null && period.to !== null
      ? t("portal.period.range", { from: formatDay(period.from), to: formatDay(period.to) })
      : t(PERIOD_LABEL[period.kind]);
}
