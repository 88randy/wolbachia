import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { VisibilityControl } from "../visibility/VisibilityControl";
import { RubricLookupDetail } from "./RubricLookupDetail";
import { RubricLookupForm } from "./RubricLookupForm";
import { RubricLookupStatus } from "./RubricLookupStatus";
import { useRubricLookup } from "./use-rubric-lookup";
import type { EvaluationScope, RubricVersion } from "./evaluation-query";
interface Props {
  scope: EvaluationScope;
  onSelect?: (version: RubricVersion) => void;
}
export function RubricLookup({ scope, onSelect }: Props) {
  const { t } = useTranslation();
  const model = useRubricLookup(scope);
  const rubric = model.rubric;
  const choose = onSelect ? { onSelect } : {};
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Section title={t("evaluations.rubric.title")}>
        <RubricLookupForm scope={scope} model={model} />
        <RubricLookupStatus model={model} />
        {rubric && <RubricLookupDetail scope={scope} rubric={rubric} {...choose} />}
      </Section>
      {rubric && (
        <VisibilityControl
          key={rubric.id}
          scope={scope}
          kind="evaluation_rubric"
          itemId={rubric.id}
        />
      )}
    </div>
  );
}
