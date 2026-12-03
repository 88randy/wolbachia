import { StatusBadge } from "@/components/kit/StatusBadge";
import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { InlineNotice } from "../../ui/InlineNotice";
import { EligibilityFacts } from "./EligibilityFacts";
import { eligibilityBlockerKey } from "./eligibility-blockers";
export function EligibilityResult({ result }: { result: Schemas["EligibilityRead"] }) {
  const { t } = useTranslation();
  return (
    <Section title={t("trainings.eligibility.title")}>
      <StatusBadge
        domain="trainingEligibility"
        state={result.training_eligible ? "eligible" : "blocked"}
      />
      <p>{t("trainings.eligibility.factual")}</p>
      {!result.training_eligible && (
        <InlineNotice tone="warning">{t("trainings.eligibility.unblocker")}</InlineNotice>
      )}
      <ul>
        {result.blockers.map((code) => (
          <li key={code}>{t(eligibilityBlockerKey(code))}</li>
        ))}
      </ul>
      <EligibilityFacts result={result} />
    </Section>
  );
}
