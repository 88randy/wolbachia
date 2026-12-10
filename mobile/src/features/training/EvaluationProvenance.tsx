import { useT } from "../../i18n/I18nProvider.tsx";
import { TrainingFact } from "./TrainingFact.tsx";
import type { EvaluationFeedback } from "./types.ts";

/** Each fact renders only when the rubric's visibility let the server include it. */
export function EvaluationProvenance({ row }: { readonly row: EvaluationFeedback }) {
  const t = useT();
  const corrected = row.history?.some((entry) => entry.corrected) ?? false;
  return (
    <>
      <TrainingFact label="trainings.mobile.score" value={row.score} />
      <TrainingFact label="trainings.mobile.reason" value={row.observations} />
      <TrainingFact label="trainings.mobile.evaluator" value={row.evaluator_name} />
      <TrainingFact
        label="trainings.mobile.revision"
        value={corrected ? `${String(row.revision)} (${t("trainings.mobile.corrected")})` : null}
      />
    </>
  );
}
