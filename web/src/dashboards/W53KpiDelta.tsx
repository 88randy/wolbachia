import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useLanguage } from "../i18n/use-language";

/** Absolute changes preserve measured zero; unavailable comparisons stay unavailable. */
export function W53KpiDelta({
  current,
  previous,
}: {
  current: number | null;
  previous: number | null;
}) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const format = useMemo(
    () => new Intl.NumberFormat(language, { maximumFractionDigits: 1, signDisplay: "always" }),
    [language],
  );
  const delta = current === null || previous === null ? null : current - previous;
  const tone =
    delta === null || delta === 0
      ? "text-ink-2"
      : delta > 0
        ? "text-success-fg"
        : "text-critical-fg";
  return (
    <span className={`font-mono text-xs tabular-nums ${tone}`}>
      {t("analytics.w53.deltaPrevious", { value: delta === null ? "—" : format.format(delta) })}
    </span>
  );
}
