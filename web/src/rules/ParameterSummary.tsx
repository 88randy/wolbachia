import { useTranslation } from "react-i18next";
import { FactList } from "../components/kit/FactList";
import { Section } from "../components/kit/Section";
import type { RuleParameter } from "./rules-query";
import { useParameterFacts } from "./use-parameter-facts";

/** The rail card of the parameter: value in force, dates and bounds. */
export function ParameterSummary({ parameter }: { parameter: RuleParameter }) {
  const { t } = useTranslation();
  return (
    <Section title={t("rules.summary.title")}>
      <FactList facts={useParameterFacts(parameter)} />
    </Section>
  );
}
