/* eslint-disable max-lines-per-function -- presentational JSX of a dashboard; splitting it into one-use fragments would hurt readability. */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ChartTableData } from "@/components/kit/ChartDataTable";
import type { Granularity } from "../dashboard-filters";
import type { PrevalencePeriod } from "./prevalence-query";
import { useW54Format } from "./use-w54-format";
import { prevalenceFigures } from "./w54-figures";
import { W54FigureLink } from "./W54FigureLink";
import { w54ReasonKey } from "./w54-reason";

const COLUMNS = ["period", "positive", "valid", "n", "value", "interval"] as const;
const NOTE = "mt-1 block max-w-52 text-caption whitespace-normal text-ink-2";

/** The chart's periods as table rows: the same API values, links and partial marks. */
export function useW54Table(
  series: readonly PrevalencePeriod[],
  granularity: Granularity,
): ChartTableData {
  const { t } = useTranslation();
  const format = useW54Format();
  const partial = t(
    granularity === "week" ? "analytics.w54.partialWeek" : "analytics.w54.partialPeriod",
  );
  const rows = series.map(({ metric, ...period }) => {
    const cells: Record<string, ReactNode> = {
      period: (
        <span className="font-mono">
          {format.epiWeek({ metric, ...period }, true)}
          {metric.partial && <span className={NOTE}>{partial}</span>}
        </span>
      ),
    };
    for (const figure of prevalenceFigures(metric, format))
      cells[figure.key] = (
        <>
          <W54FigureLink filters={figure.filters}>{figure.text}</W54FigureLink>
          {figure.key === "value" && metric.reason && (
            <span className={NOTE}>{t(w54ReasonKey(metric.reason))}</span>
          )}
        </>
      );
    return { key: period.period, cells };
  });
  return {
    columns: COLUMNS.map((key, index) => ({
      key,
      label: t(`analytics.w54.${key}`),
      numeric: index > 0,
    })),
    rows,
  };
}
