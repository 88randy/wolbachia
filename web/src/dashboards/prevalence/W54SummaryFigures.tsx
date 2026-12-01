import { useTranslation } from "react-i18next";
import type { PrevalenceMetric } from "./prevalence-query";
import { useW54Format } from "./use-w54-format";
import { prevalenceFigures } from "./w54-figures";
import { W54FigureLink } from "./W54FigureLink";

export function W54SummaryFigures({ metric }: { metric: PrevalenceMetric }) {
  const { t } = useTranslation();
  const figures = prevalenceFigures(metric, useW54Format());
  return (
    <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-4">
      {figures.map((figure) => (
        <div key={figure.key}>
          <dt className="text-xs text-ink-2">{t(`analytics.w54.${figure.key}`)}</dt>
          <dd className="m-0 mt-2 font-mono text-2xl tabular-nums">
            <W54FigureLink filters={figure.filters}>{figure.text}</W54FigureLink>
          </dd>
        </div>
      ))}
    </dl>
  );
}
