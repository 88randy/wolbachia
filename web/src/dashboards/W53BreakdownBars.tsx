import { HorizontalBarChart } from "@/components/kit/HorizontalBarChart";
import type { HorizontalBar } from "@/components/kit/HorizontalBarChart";
import { useLanguage } from "../i18n/use-language";

/** Groups with an average as ranked bars; groups without one stay in the table only. */
export function W53BreakdownBars({
  bars,
  label,
}: {
  bars: readonly HorizontalBar[];
  label: string;
}) {
  const { language } = useLanguage();
  const format = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  if (bars.length === 0) return null;
  return (
    <HorizontalBarChart
      bars={bars}
      ariaLabel={label}
      formatValue={(value) => format.format(value)}
    />
  );
}
