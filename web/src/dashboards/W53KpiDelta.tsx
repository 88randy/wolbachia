import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { FigureDelta } from "@/components/kit/FigureDelta";
import { useLanguage } from "../i18n/use-language";

const WEEK = /W(\d{2})$/;

/** Absolute change against the previous epi week ("+1 vs. S48"); unavailable stays "—". */
export function W53KpiDelta({
  current,
  previous,
  previousWeek,
}: {
  current: number | null;
  previous: number | null;
  /** `YYYY-Www` of the comparison week. */
  previousWeek: string | undefined;
}) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const format = useMemo(
    () => new Intl.NumberFormat(language, { maximumFractionDigits: 1, signDisplay: "always" }),
    [language],
  );
  const delta = current === null || previous === null ? null : current - previous;
  const value = delta === null ? "—" : format.format(delta);
  const weekNumber = WEEK.exec(previousWeek ?? "")?.[1];
  const week = weekNumber ? t("analytics.epiWeek", { week: Number(weekNumber) }) : "";
  const tone = delta === null || delta === 0 ? "flat" : delta > 0 ? "up" : "down";
  return (
    <FigureDelta
      short={t("analytics.w53.deltaShort", { value, week })}
      full={t("analytics.w53.deltaPrevious", { value })}
      tone={tone}
    />
  );
}
