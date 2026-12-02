import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FigureRow } from "@/components/kit/FigureRow";
import { FigureTile } from "@/components/kit/FigureTile";
import type { PrevalenceMetric } from "./prevalence-query";
import { useW54Format } from "./use-w54-format";
import { prevalenceFigures } from "./w54-figures";
import { W54FigureLink } from "./W54FigureLink";
import { w54ReasonKey } from "./w54-reason";

type Filters = Parameters<typeof W54FigureLink>[0]["filters"];

/** The tile link to the exact sample cohort; an unavailable value has none. */
function cohortLink(filters: Filters) {
  if (filters === null) return undefined;
  return function CohortLink(body: ReactNode, className: string) {
    return (
      <W54FigureLink filters={filters} className={className}>
        {body}
      </W54FigureLink>
    );
  };
}

/** Headline prevalence figures; each tile opens its exact sample cohort. The target is plain text. */
export function W54Summary({ metric }: { metric: PrevalenceMetric }) {
  const { t } = useTranslation();
  const format = useW54Format();
  const reason = metric.reason && t(w54ReasonKey(metric.reason));
  return (
    <FigureRow label={t("analytics.w54.summary")}>
      {prevalenceFigures(metric, format).map(({ key, text, filters }) => (
        <FigureTile
          key={key}
          label={t(`analytics.w54.${key}`)}
          value={text}
          link={cohortLink(filters)}
        >
          {key === "value" && reason}
        </FigureTile>
      ))}
      <FigureTile
        label={t("analytics.w54.targetLine")}
        value={format.percent(metric.internal_target.value)}
        hint={t("analytics.w54.targetHint")}
      />
    </FigureRow>
  );
}
