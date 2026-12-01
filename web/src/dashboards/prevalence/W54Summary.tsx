import { useTranslation } from "react-i18next";
import { Card } from "../../ui/Card";
import type { PrevalenceMetric } from "./prevalence-query";
import { w54ReasonKey } from "./w54-reason";
import { W54SummaryFigures } from "./W54SummaryFigures";
import { W54Target } from "./W54Target";

export function W54Summary({ metric }: { metric: PrevalenceMetric }) {
  const { t } = useTranslation();
  return (
    <Card title={t("analytics.w54.summary")}>
      <W54SummaryFigures metric={metric} />
      {metric.reason && <p className="mt-3 text-sm text-ink-2">{t(w54ReasonKey(metric.reason))}</p>}
      <W54Target metric={metric} />
      {metric.partial && (
        <p className="mt-2 text-xs text-ink-2">{t("analytics.w54.partialPeriod")}</p>
      )}
    </Card>
  );
}
