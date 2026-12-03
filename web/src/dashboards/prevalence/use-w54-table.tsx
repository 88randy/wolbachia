import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ChartTableData } from "@/components/kit/ChartDataTable";
import { NumberCell } from "@/components/kit/NumberCell";
import type { Granularity } from "../dashboard-filters";
import type { PrevalencePeriod } from "./prevalence-query";
import { useW54Format } from "./use-w54-format";
import { prevalenceFigures } from "./w54-figures";
import { W54FigureLink } from "./W54FigureLink";
import { w54ReasonKey } from "./w54-reason";

const COLUMNS = ["period", "positive", "valid", "n", "value", "interval"] as const;
/** Counts open their sample cohort through the kit `NumberCell`; ratios keep their own text. */
const COUNTS: Partial<Record<string, "numerator" | "denominator" | "n">> = {
  positive: "numerator",
  valid: "denominator",
  n: "n",
};
const samplesLink = (filters: Readonly<Record<string, string>>) => ({
  to: "/dashboards/prevalence/samples" as const,
  search: { ...filters },
});
const NOTE = "block max-w-72 text-caption font-normal whitespace-normal text-ink-2";

/** The period name, with its partial or null-value note as a muted second line. */
function PeriodCell({ name, notes }: { name: string; notes: readonly (string | false)[] }) {
  return (
    <>
      {name}
      {notes.map(
        (note) =>
          note !== false && (
            <span key={note} className={NOTE}>
              {note}
            </span>
          ),
      )}
    </>
  );
}

/** Counts through `NumberCell`; the ratio and interval keep their cohort link text. */
function figureCells(
  metric: PrevalencePeriod["metric"],
  format: ReturnType<typeof useW54Format>,
  name: string,
) {
  const cells: Record<string, ReactNode> = {};
  for (const figure of prevalenceFigures(metric, format)) {
    const count = COUNTS[figure.key];
    cells[figure.key] =
      count && figure.filters ? (
        <NumberCell value={metric[count]} link={samplesLink(figure.filters)} filter={name} />
      ) : (
        <W54FigureLink filters={figure.filters}>{figure.text}</W54FigureLink>
      );
  }
  return cells;
}

/** The chart's periods as table rows: the same API values and links; numbers on one line. */
export function useW54Table(
  series: readonly PrevalencePeriod[],
  granularity: Granularity,
): ChartTableData {
  const { t } = useTranslation();
  const format = useW54Format();
  const partialKey =
    granularity === "week" ? "analytics.w54.partialWeek" : "analytics.w54.partialPeriod";
  const rows = series.map((period) => {
    const { metric } = period;
    const reason = metric.reason ? t(w54ReasonKey(metric.reason)) : false;
    const notes: (string | false)[] = [metric.partial ? t(partialKey) : false, reason];
    const cells: Record<string, ReactNode> = {
      period: <PeriodCell name={format.epiWeek(period, true)} notes={notes} />,
    };
    Object.assign(cells, figureCells(metric, format, format.epiWeek(period, true)));
    return { key: period.period, cells };
  });
  const columns = COLUMNS.map((key, i) => ({
    key,
    label: t(`analytics.w54.${key}`),
    numeric: i > 0,
  }));
  return { columns, rows };
}
