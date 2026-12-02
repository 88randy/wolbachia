import { useTranslation } from "react-i18next";
import { Section } from "@/components/kit/Section";
import type { PrevalenceMetric } from "./prevalence-query";
import { useW54Format } from "./use-w54-format";
import { W54FigureLink } from "./W54FigureLink";

const EXCLUSIONS = [
  ["invalid", "invalid"],
  ["disputed", "disputed"],
  ["unreceived", "unreceived"],
  ["missing_result", "missingResult"],
  ["voided", "voided"],
  ["unapplied", "unapplied"],
] as const;

export function W54Exclusions({ metric }: { metric: PrevalenceMetric }) {
  const { t } = useTranslation();
  const format = useW54Format();
  return (
    <Section title={t("analytics.w54.exclusions")} description={t("analytics.w54.exclusionHint")}>
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-3 p-0 text-label">
        {EXCLUSIONS.map(([cohort, key]) => (
          <li key={cohort}>
            <W54FigureLink filters={{ ...metric.link_filters, cohort_status: cohort }}>
              {t(`analytics.w54.${key}`)}
              {" · "}
              <span className="font-mono tabular-nums">
                {format.number(metric.exclusions[cohort])}
              </span>
            </W54FigureLink>
          </li>
        ))}
      </ul>
    </Section>
  );
}
