import { useTranslation } from "react-i18next";
import { FigureRow } from "@/components/kit/FigureRow";
import { FigureTile } from "@/components/kit/FigureTile";
import type { PrevalenceMetric } from "./prevalence-query";
import { useW54Format } from "./use-w54-format";
import { prevalenceFigures } from "./w54-figures";
import { W54FigureLink } from "./W54FigureLink";
import { w54ReasonKey } from "./w54-reason";

const NOTE = "m-0 text-caption text-ink-2";

/** Headline prevalence figures, each linked to its exact sample cohort; the target is plain text. */
export function W54Summary({ metric }: { metric: PrevalenceMetric }) {
  const { t } = useTranslation();
  const format = useW54Format();
  return (
    <FigureRow label={t("analytics.w54.summary")}>
      {prevalenceFigures(metric, format).map((figure) => (
        <FigureTile
          key={figure.key}
          label={t(`analytics.w54.${figure.key}`)}
          value={<W54FigureLink filters={figure.filters}>{figure.text}</W54FigureLink>}
        >
          {figure.key === "value" && metric.reason && (
            <p className={NOTE}>{t(w54ReasonKey(metric.reason))}</p>
          )}
          {figure.key === "value" && metric.partial && (
            <p className={NOTE}>{t("analytics.w54.partialPeriod")}</p>
          )}
        </FigureTile>
      ))}
      <FigureTile
        label={t("analytics.w54.targetLine")}
        value={format.percent(metric.internal_target.value)}
      >
        <p className={NOTE}>{t("analytics.w54.targetHint")}</p>
      </FigureTile>
    </FigureRow>
  );
}
