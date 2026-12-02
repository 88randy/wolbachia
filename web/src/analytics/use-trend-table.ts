import { useTranslation } from "react-i18next";
import type { ChartTableData } from "@/components/kit/ChartDataTable";
import { useLanguage } from "../i18n/use-language";
import type { ChartProps } from "./chart-types";

/** Every label and raw value of the trend, unsampled, as table rows. */
export function useTrendTable({ labels, series, valueSuffix = "" }: ChartProps): ChartTableData {
  const { t } = useTranslation();
  const { language } = useLanguage();
  return {
    columns: [
      { key: "period", label: t("analytics.chart.period") },
      ...series.map((item) => ({ key: item.id, label: item.label, numeric: true })),
    ],
    rows: labels.map((label, index) => ({
      key: `${String(index)}-${label}`,
      cells: {
        period: label,
        ...Object.fromEntries(
          series.map((item) => {
            const value = item.values[index];
            const text =
              value === undefined ? "—" : `${value.toLocaleString(language)}${valueSuffix}`;
            return [item.id, text] as const;
          }),
        ),
      },
    })),
  };
}
