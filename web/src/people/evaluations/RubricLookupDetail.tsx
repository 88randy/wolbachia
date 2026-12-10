import { useTranslation } from "react-i18next";
import { RubricVersions } from "./RubricVersions";
import type { RubricLookupModel } from "./use-rubric-lookup";
import type { EvaluationScope, RubricVersion } from "./evaluation-query";

interface Props {
  scope: EvaluationScope;
  rubric: NonNullable<RubricLookupModel["rubric"]>;
  onSelect?: (version: RubricVersion) => void;
}

/** The rubric found by its exact code and its versions, one of which may be chosen. */
export function RubricLookupDetail({ scope, rubric, onSelect }: Props) {
  const { t } = useTranslation();
  return (
    <>
      <p>
        {rubric.code}
        {t("evaluations.rubric.separator")}
        {rubric.name}
      </p>
      <p>{t("evaluations.rubric.choose")}</p>
      <RubricVersions
        key={rubric.id}
        scope={scope}
        id={rubric.id}
        {...(onSelect ? { onSelect } : {})}
      />
    </>
  );
}
