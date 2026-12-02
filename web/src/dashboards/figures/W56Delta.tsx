import { ArrowDown, ArrowUp, Equal } from "lucide-react";
import { useTranslation } from "react-i18next";
import { figureReasonKey } from "./figure-reason";
import type { FigureComparisonRow } from "./figure-query";
import { useFigureFormat } from "./use-figure-format";

/** Change against the preceding window: sign + arrow + words, or "—" and why there is none. */
export function W56Delta({ row }: { row: FigureComparisonRow }) {
  const { t } = useTranslation();
  const format = useFigureFormat();
  const { delta } = row;
  if (delta === null) {
    const reason = row.previous_figure.reason ?? row.figure.reason;
    return (
      <span className="flex flex-col gap-1">
        <span className="font-mono">—</span>
        <span className="max-w-56 text-caption whitespace-normal text-ink-2">
          {t(reason ? figureReasonKey(reason) : "figures.reason.noDelta")}
        </span>
      </span>
    );
  }
  const Icon = delta === 0 ? Equal : delta > 0 ? ArrowUp : ArrowDown;
  const words =
    delta === 0 ? "figures.delta.same" : delta > 0 ? "figures.delta.up" : "figures.delta.down";
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon aria-hidden="true" className="size-3.5" />
      <span className="font-mono tabular-nums">
        {format.signed(delta, row.figure.unit)}
        {row.figure.unit === "percent" && ` ${t("figures.delta.points")}`}
      </span>
      <span className="text-caption text-ink-2">{t(words)}</span>
    </span>
  );
}
