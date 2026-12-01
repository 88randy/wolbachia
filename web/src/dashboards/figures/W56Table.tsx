/* eslint-disable max-lines-per-function -- presentational JSX of a screen; splitting it into one-use fragments would hurt readability. */
import { useTranslation } from "react-i18next";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollRegion } from "../../ui/ScrollRegion";
import type { FigureComparison } from "./figure-query";
import { W56Row } from "./W56Row";

/** Metrics with a real ratio show their numerator and denominator; counts have no denominator. */
const RATIO_METRICS: readonly string[] = ["prevalence", "coverage", "fuel_litres_per_km"];

/** The chart's data, always visible and keyboard-scrollable, with source links per figure. */
export function W56Table({
  comparison,
  caption,
}: {
  comparison: FigureComparison;
  caption: string;
}) {
  const { t } = useTranslation();
  const byQuadrant = comparison.group_by === "quadrant";
  const ratio = RATIO_METRICS.includes(comparison.metric);
  const headers = [
    ...(byQuadrant
      ? (["comparison.col.quadrant", "comparison.col.center"] as const)
      : (["comparison.col.center"] as const)),
    ...(ratio ? (["figures.w56.denominator", "figures.w56.numerator"] as const) : []),
    "figures.w56.current",
    "figures.w56.previous",
    "figures.w56.change",
  ] as const;
  const firstNumeric = byQuadrant ? 2 : 1;
  return (
    <ScrollRegion
      label={caption}
      className="max-h-[32rem] overflow-auto rounded-xl border border-line"
    >
      <Table aria-label={caption}>
        <TableHeader className="sticky top-0 z-10 bg-surface-muted">
          <TableRow>
            {headers.map((key, index) => (
              <TableHead
                key={key}
                scope="col"
                className={index >= firstNumeric ? "text-right" : undefined}
              >
                {t(key)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {comparison.results.map((row) => (
            <W56Row key={row.id} row={row} byQuadrant={byQuadrant} ratio={ratio} />
          ))}
        </TableBody>
      </Table>
    </ScrollRegion>
  );
}
