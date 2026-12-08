import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FigureTile } from "@/components/kit/FigureTile";
import { useFormatNumber } from "../../format/use-formatters";
import { LarvalMetricValue } from "../../lab/larval/LarvalMetricValue";
import { METRIC_LABELS } from "../../lab/larval/larval-query";
import type { LarvalMetric } from "../../lab/larval/larval-query";
import type { LarvalFigure } from "./larval-dashboard-query";

/**
 * One index of the period. The value is the API's (a number, "Sin verificar" or no base); the tile
 * opens the survey list with the exact filters the API sent, and the sums behind it stay visible.
 */
export function LarvalFigureTile({
  metric,
  figure,
}: {
  metric: LarvalMetric;
  figure: LarvalFigure;
}) {
  const { t } = useTranslation();
  const formatNumber = useFormatNumber();
  const label = <h3 className="m-0 text-caption font-medium">{t(METRIC_LABELS[metric])}</h3>;
  return (
    <FigureTile
      label={label}
      value={<LarvalMetricValue value={figure.value} unit={figure.unit} reason={figure.reason} />}
      link={(body, className) => (
        <Link to="/lab/larval-surveys" search={figure.link_filters} className={className}>
          {body}
        </Link>
      )}
    >
      <p className="m-0 text-caption text-ink-2 tabular-nums">
        {formatNumber(figure.numerator)} / {formatNumber(figure.denominator)}
      </p>
    </FigureTile>
  );
}
