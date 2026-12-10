import { useT, useLocale } from "../../i18n/I18nProvider.tsx";
import { StatusCard } from "../../ui/StatusCard.tsx";
import { trainingDate } from "./presentation.ts";
import type { EvaluationFeedback } from "./types.ts";
import { EvaluationProvenance } from "./EvaluationProvenance.tsx";
import { TrainingFact } from "./TrainingFact.tsx";

const OUTCOME_KEYS = {
  pass: "trainings.mobile.pass",
  low: "trainings.mobile.low",
  critical_failure: "trainings.mobile.critical",
  incomplete: "trainings.mobile.incomplete",
} as const;
interface Props {
  readonly row: EvaluationFeedback;
  readonly timeZone: string;
}
export function EvaluationCard({ row, timeZone }: Props) {
  const t = useT();
  const locale = useLocale();
  const outcome = row.outcome ?? "incomplete";
  const date = trainingDate(row.observed_at, locale, timeZone);
  return (
    <StatusCard
      title={row.rubric.name || row.rubric.code || t("courier.flow.training.evaluation")}
      statusLabel={t(row.voided ? "trainings.mobile.voided" : OUTCOME_KEYS[outcome])}
      tone={row.voided ? "info" : outcome === "pass" ? "success" : "warning"}
    >
      <TrainingFact label="trainings.mobile.observedAt" value={date} />
      <EvaluationProvenance row={row} />
    </StatusCard>
  );
}
