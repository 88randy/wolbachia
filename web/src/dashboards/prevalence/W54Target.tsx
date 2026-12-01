import { useTranslation } from "react-i18next";
import type { PrevalenceMetric } from "./prevalence-query";
import { useW54Format } from "./use-w54-format";

export function W54Target({ metric }: { metric: PrevalenceMetric }) {
  const { t } = useTranslation();
  const format = useW54Format();
  return (
    <p className="mt-3 text-sm text-ink-2">
      {t("analytics.w54.target")}{" "}
      <span className="font-mono tabular-nums">{format.percent(metric.internal_target.value)}</span>
      {" · "}
      {t("analytics.w54.targetHint")}
    </p>
  );
}
