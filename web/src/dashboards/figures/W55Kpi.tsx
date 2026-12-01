import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import type { Figure, OperationsMetric } from "./figure-query";
import { METRIC_LABELS } from "./figure-metrics";
import { FigureValue } from "./FigureValue";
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
  const basis = figure.temporal_basis ? BASIS[figure.temporal_basis] : undefined;
  return (
    <li className="min-w-0 rounded-2xl border border-line bg-surface p-4 text-ink shadow-card">
      <h3 className="m-0 text-sm font-semibold">{t(METRIC_LABELS[metric])}</h3>
      <div className="mt-2 text-2xl">
        <FigureValue figure={figure} />
      </div>
      <W55Parts metric={metric} figure={figure} />
      <W55Exclusions figure={figure} />
      {basis && <p className="m-0 mt-3 text-xs text-ink-2">{t(basis)}</p>}
    </li>
  );
}
