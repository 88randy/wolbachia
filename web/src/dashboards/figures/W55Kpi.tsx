import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { FigureTile } from "@/components/kit/FigureTile";
import { FigureUnavailable } from "@/components/kit/FigureUnavailable";
import type { Figure, OperationsMetric } from "./figure-query";
import { METRIC_LABELS } from "./figure-metrics";
import { FigureLink } from "./FigureLink";
import { partTarget } from "./figure-link";
import { figureReasonKey } from "./figure-reason";
import { useFigureFormat } from "./use-figure-format";
import { W55Exclusions } from "./W55Exclusions";
import { W55Parts } from "./W55Parts";

const BASIS: Readonly<Record<string, MessageKey>> = {
  current: "figures.basis.current",
  due_date: "figures.basis.dueDate",
  received: "figures.basis.received",
  shift_opened: "figures.basis.shiftOpened",
};

/** One operations figure: the tile opens its source list; parts and exclusions keep their own. */
export function W55Kpi({ metric, figure }: { metric: OperationsMetric; figure: Figure }) {
  const { t } = useTranslation();
  const format = useFigureFormat();
  const label = (
    <h3 className="m-0 truncate text-caption font-medium">{t(METRIC_LABELS[metric])}</h3>
  );
  if (figure.value === null)
    return <FigureUnavailable label={label} reason={t(figureReasonKey(figure.reason ?? ""))} />;
  const basis = figure.temporal_basis ? BASIS[figure.temporal_basis] : undefined;
  return (
    <FigureTile
      label={label}
      value={format.value(figure)}
      hint={basis && t(basis)}
      link={(body, className) => (
        <FigureLink target={partTarget(figure, "value")} className={className}>
          {body}
        </FigureLink>
      )}
    >
      <W55Parts metric={metric} figure={figure} />
      <W55Exclusions figure={figure} />
    </FigureTile>
  );
}
