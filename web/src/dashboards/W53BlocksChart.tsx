import { useTranslation } from "react-i18next";
import { HorizontalBarChart } from "@/components/kit/HorizontalBarChart";
import { useLanguage } from "../i18n/use-language";
import type { W53Block } from "./w53-query";

/** Eggs per counted paddle by block; blocks without an average stay in the table only. */
export function W53BlocksChart({ blocks }: { blocks: readonly W53Block[] }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const format = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  const bars = blocks.flatMap(({ block_code: name, eggs_per_counted: { value } }) =>
    value === null ? [] : [{ name: name ?? "—", value }],
  );
  if (bars.length === 0) return null;
  return (
    <HorizontalBarChart
      bars={bars}
      ariaLabel={t("analytics.w53.chartLabel")}
      formatValue={(value) => format.format(value)}
    />
  );
}
