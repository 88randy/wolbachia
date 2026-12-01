import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useLanguage } from "../../i18n/use-language";
import type { PrevalenceMetric, PrevalencePeriod } from "./prevalence-query";

const API_EPI_WEEK = /^(\d{4})-W(\d{2})$/;

/** API percentages and Wilson bounds are formatted, never recalculated. */
export function useW54Format() {
  const { language } = useLanguage();
  const { t } = useTranslation();
  const format = useMemo(
    () => new Intl.NumberFormat(language, { maximumFractionDigits: 1 }),
    [language],
  );
  const number = (value: number) => format.format(value);
  const percent = (value: number | null) => (value === null ? "—" : `${number(value)} %`);
  const interval = ({ confidence_interval: ci }: PrevalenceMetric) =>
    ci.lower === null || ci.upper === null ? "—" : `${number(ci.lower)}–${number(ci.upper)} %`;
  /** Localizes the API's `YYYY-Www` label; the week is never derived from dates here. */
  const epiWeek = ({ epi_week: label, period }: PrevalencePeriod, long: boolean) => {
    const [, year, week] = API_EPI_WEEK.exec(label ?? "") ?? [];
    if (year === undefined || week === undefined) return label ?? period;
    return long
      ? t("analytics.epiWeekLong", { week: Number(week), year })
      : t("analytics.epiWeek", { week: Number(week) });
  };
  return { number, percent, interval, epiWeek };
}
