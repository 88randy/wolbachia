import { StatusBadge } from "@/components/kit/StatusBadge";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { Section } from "../../components/kit/Section";
import styles from "./evaluations.module.css";
type Result = Pick<Schemas["EvaluationResult"], "outcome" | "score" | "completion_sequence">;
export function EvaluationResult({ result }: { result: Result }) {
  const { t } = useTranslation();
  return (
    <Section title={t("evaluations.result.title")}>
      <StatusBadge domain="evaluation" state={result.outcome} />
      <dl className={styles.facts}>
        <dt>{t("evaluations.result.score")}</dt>
        <dd>{result.score ?? t("evaluations.field.unanswered")}</dd>
        <dt>{t("evaluations.result.sequence")}</dt>
        <dd>{result.completion_sequence ?? t("evaluations.field.unanswered")}</dd>
      </dl>
    </Section>
  );
}
