import { useTranslation } from "react-i18next";
import { TableCell } from "@/components/ui/table";
import type { PrevalenceMetric } from "./prevalence-query";
import { useW54Format } from "./use-w54-format";
import { W54FigureLink } from "./W54FigureLink";
import { prevalenceFigures } from "./w54-figures";
import { w54ReasonKey } from "./w54-reason";

export function W54MetricCells({ metric }: { metric: PrevalenceMetric }) {
  const { t } = useTranslation();
  const format = useW54Format();
  const figures = prevalenceFigures(metric, format);
  const cells = [...figures.slice(1, 4), figures[0], figures[4]];
  return cells.map((cell) => (
    <TableCell key={cell.key} className="text-right font-mono tabular-nums">
      <W54FigureLink filters={cell.filters}>{cell.text}</W54FigureLink>
      {cell.key === "value" && metric.reason && (
        <p className="mt-1 max-w-52 whitespace-normal text-xs text-ink-2">
          {t(w54ReasonKey(metric.reason))}
        </p>
      )}
    </TableCell>
  ));
}
