import { useTranslation } from "react-i18next";
import { FigureValue } from "./FigureValue";
import type { Figure, OperationsMetric } from "./figure-query";
import type { MessageKey } from "@wolbachia/i18n";

/** Metrics that have a genuine ratio: what the API calls numerator and denominator. */
const PARTS: Partial<Record<OperationsMetric, readonly [MessageKey, MessageKey]>> = {
  coverage: ["figures.part.done", "figures.part.planned"],
  fuel_litres_per_km: ["figures.part.litres", "figures.part.km"],
};

export function W55Parts({ metric, figure }: { metric: OperationsMetric; figure: Figure }) {
  const { t } = useTranslation();
  const labels = PARTS[metric];
  if (!labels || figure.numerator === null) return null;
  return (
    <dl className="m-0 mt-3 grid grid-cols-2 gap-2 text-label">
      {(["numerator", "denominator"] as const).map((part, index) => (
        <div key={part}>
          <dt className="text-caption text-ink-2">{t(labels[index] ?? labels[0])}</dt>
          <dd className="m-0">
            <FigureValue figure={figure} part={part} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
