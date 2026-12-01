import { useTranslation } from "react-i18next";
import type { PrevalenceMetric } from "./prevalence-query";
import { useW54Format } from "./use-w54-format";
import { W54FigureLink } from "./W54FigureLink";

export function W54Target({ metric }: { metric: PrevalenceMetric }) {
  const { t } = useTranslation();
  const format = useW54Format();
  return (
    <p className="mt-3 text-sm text-ink-2">
      {t("analytics.w54.target")}{" "}
      <W54FigureLink filters={metric.link_filters}>
        {format.percent(metric.internal_target.value)}
      </W54FigureLink>
      {" · "}
      {t("analytics.w54.targetHint")}
    </p>
  );
}
