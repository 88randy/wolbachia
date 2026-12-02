import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { FigureTile } from "@/components/kit/FigureTile";
import type { Figure, OperationsMetric } from "./figure-query";
import { METRIC_LABELS } from "./figure-metrics";
import { FigureLink } from "./FigureLink";
import { FigureNotes } from "./FigureNotes";
import { partTarget } from "./figure-link";
import { useFigureFormat } from "./use-figure-format";
import { W55Exclusions } from "./W55Exclusions";
import { W55Parts } from "./W55Parts";

const BASIS: Readonly<Record<string, MessageKey>> = {
  current: "figures.basis.current",
  due_date: "figures.basis.dueDate",
  received: "figures.basis.received",
  shift_opened: "figures.basis.shiftOpened",
};

/** One operations figure: name, value (or why there is none), parts, exclusions and time basis. */
export function W55Kpi({ metric, figure }: { metric: OperationsMetric; figure: Figure }) {
  const { t } = useTranslation();
  const format = useFigureFormat();
  const basis = figure.temporal_basis ? BASIS[figure.temporal_basis] : undefined;
  return (
    <FigureTile
      label={<h3 className="m-0 text-caption font-medium">{t(METRIC_LABELS[metric])}</h3>}
      value={
        <FigureLink target={figure.value === null ? null : partTarget(figure, "value")}>
          {format.value(figure)}
        </FigureLink>
      }
    >
      <FigureNotes figure={figure} />
      <W55Parts metric={metric} figure={figure} />
      <W55Exclusions figure={figure} />
      {basis && <p className="m-0 text-caption text-ink-2">{t(basis)}</p>}
    </FigureTile>
  );
}
