import type { MessageKey } from "@wolbachia/i18n";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ChartTableData } from "@/components/kit/ChartDataTable";
import { W53BlockFigure } from "./W53BlockFigure";
import { W53FigureLink } from "./W53FigureLink";
import { W53MetricValue } from "./W53MetricValue";
import type { W53Block } from "./w53-query";

const FIELDS = ["counted", "positive", "eggs", "excluded", "missing_count"] as const;
const COLUMNS: readonly [string, MessageKey][] = [
  ["block", "analytics.w53.block"],
  ["counted", "analytics.w53.counted"],
  ["positive", "analytics.w53.positive"],
  ["eggs", "analytics.w53.eggs"],
  ["excluded", "analytics.w53.excluded"],
  ["missing_count", "analytics.w53.missingCount"],
  ["average", "analytics.w53.average"],
];
const LINK = "text-action underline";

function blockCells(block: W53Block, zeroDenominator: string) {
  const cells: Record<string, ReactNode> = {
    block: (
      <W53FigureLink block={block} className={LINK}>
        {block.block_code}
      </W53FigureLink>
    ),
    average: (
      <>
        <W53FigureLink block={block} className={LINK}>
          <W53MetricValue metric={block.eggs_per_counted} />
        </W53FigureLink>
        {block.eggs_per_counted.reason === "zero_denominator" && (
          <span className="mt-1 block max-w-52 font-sans text-caption text-ink-2">
            {zeroDenominator}
          </span>
        )}
      </>
    ),
  };
  for (const field of FIELDS) cells[field] = <W53BlockFigure block={block} field={field} />;
  return cells;
}

/** The block chart's rows: every figure links to the same block drill-down. */
export function useW53BlockTable(blocks: readonly W53Block[]): ChartTableData {
  const { t } = useTranslation();
  return {
    columns: COLUMNS.map(([key, label], index) => ({ key, label: t(label), numeric: index > 0 })),
    rows: blocks.map((block) => ({
      key: block.block_id,
      cells: blockCells(block, t("analytics.w53.zeroDenominator")),
    })),
  };
}
