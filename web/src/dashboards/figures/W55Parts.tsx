import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import { FigureLink } from "./FigureLink";
import { partTarget } from "./figure-link";
import type { Figure, OperationsMetric } from "./figure-query";
import { useFigureFormat } from "./use-figure-format";

/** Metrics that have a genuine ratio: what the API calls numerator and denominator. */
const PARTS: Partial<Record<OperationsMetric, readonly [MessageKey, MessageKey]>> = {
  coverage: ["figures.part.done", "figures.part.planned"],
  fuel_litres_per_km: ["figures.part.litres", "figures.part.km"],
};

/** Numerator and denominator on one quiet line, each linked to its own records. */
export function W55Parts({ metric, figure }: { metric: OperationsMetric; figure: Figure }) {
  const { t } = useTranslation();
  const format = useFigureFormat();
  const labels = PARTS[metric];
  if (!labels || figure.numerator === null) return null;
  return (
    <p className="m-0">
      {(["numerator", "denominator"] as const).map((part, index) => (
        <span key={part}>
          {index > 0 && " · "}
          {t(labels[index] ?? labels[0])}{" "}
          <span className="font-mono tabular-nums">
            <FigureLink target={figure[part] === null ? null : partTarget(figure, part)}>
              {format.number(figure[part], 2)}
            </FigureLink>
          </span>
        </span>
      ))}
    </p>
  );
}
