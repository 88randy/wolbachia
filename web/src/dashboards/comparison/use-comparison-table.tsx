/* eslint-disable max-lines-per-function -- declarative table columns and cells; splitting them would hurt readability. */
import type { TFunction } from "i18next";
import { ArrowDown, ArrowUp, Equal } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ChartTableData } from "@/components/kit/ChartDataTable";
import { useFormatNumber } from "../../format/use-formatters";
import { rowName } from "./comparison-format";
import type { Comparison, ComparisonRow, Indicator } from "./comparison-query";

const ICON = "size-3.5";

/** Change from the previous period: arrow and words in a neutral tone, never color alone. */
function changeCell(
  row: ComparisonRow,
  isPercent: boolean,
  { t, format }: { t: TFunction; format: (n: number) => string },
): ReactNode {
  if (row.delta === null) return <span className="text-ink-2">{t("comparison.change.none")}</span>;
  if (row.delta === 0)
    return (
      <span className="inline-flex items-center gap-1.5">
        <Equal aria-hidden="true" className={ICON} />
        {t("comparison.change.same")}
      </span>
    );
  // A higher figure is not "good" or "bad" by itself for these indicators.
  const amount = t(isPercent ? "comparison.change.points" : "comparison.change.eggs", {
    value: format(Math.abs(row.delta)),
  });
  const Icon = row.delta > 0 ? ArrowUp : ArrowDown;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon aria-hidden="true" className={ICON} />
      {t(row.delta > 0 ? "comparison.change.up" : "comparison.change.down", { value: amount })}
    </span>
  );
}

/** The laboratory chart as a table: counts, result and the change from the previous period. */
export function useComparisonTable(comparison: Comparison, indicator: Indicator): ChartTableData {
  const { t } = useTranslation();
  const format = useFormatNumber();
  const isPercent = comparison.unit === "percent";
  const byQuadrant = comparison.group_by === "quadrant";
  const value = (row: ComparisonRow) =>
    row.value === null
      ? t("comparison.noValue")
      : t(isPercent ? "comparison.value.percent" : "comparison.value.eggs", {
          value: format(row.value),
        });
  const columns = [
    { key: "name", label: t(byQuadrant ? "comparison.col.quadrant" : "comparison.col.center") },
    ...(byQuadrant ? [{ key: "center", label: t("comparison.col.center") }] : []),
    { key: "den", label: t(`comparison.col.den.${indicator}`), numeric: true },
    { key: "num", label: t(`comparison.col.num.${indicator}`), numeric: true },
    { key: "value", label: t("comparison.col.value"), numeric: true },
    { key: "change", label: t("comparison.col.change"), numeric: true },
  ];
  const rows = comparison.rows.map((row) => ({
    key: row.id,
    cells: {
      name: byQuadrant ? row.quadrant_code : rowName(row),
      center: row.center_name,
      den: format(row.denominator),
      num: format(row.numerator),
      value: value(row),
      change: changeCell(row, isPercent, { t, format }),
    },
  }));
  return { columns, rows };
}
