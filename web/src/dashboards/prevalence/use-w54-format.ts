import { useMemo } from "react";
import { useLanguage } from "../../i18n/use-language";
import type { PrevalenceMetric } from "./prevalence-query";

/** API percentages and Wilson bounds are formatted, never recalculated. */
export function useW54Format() {
  const { language } = useLanguage();
  const format = useMemo(
    () => new Intl.NumberFormat(language, { maximumFractionDigits: 1 }),
    [language],
  );
  const number = (value: number) => format.format(value);
  const percent = (value: number | null) => (value === null ? "—" : `${number(value)} %`);
  const interval = ({ confidence_interval: ci }: PrevalenceMetric) =>
    ci.lower === null || ci.upper === null ? "—" : `${number(ci.lower)}–${number(ci.upper)} %`;
  return { number, percent, interval };
}
