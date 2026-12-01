import { useT } from "../../i18n/I18nProvider.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { StepQuestion } from "../field-ui/StepQuestion.tsx";
import { ChangeFrame } from "./ChangeFrame.tsx";
import { ChecklistItems } from "./ChecklistItems.tsx";
import { NextButton } from "./NextButton.tsx";
import { SaveButton } from "./SaveButton.tsx";
import { isBreakdown } from "./domain.ts";
import type { ChangeModel } from "./use-motorcycle-change.ts";

/** A breakdown continues to its report; any other reason saves here. */
function ChecklistFooter({ model }: { readonly model: ChangeModel }) {
  if (model.draft && isBreakdown(model.draft)) return <NextButton model={model} step="checklist" />;
  return (
    <SaveButton
      model={model}
      onSave={() => {
        void model.save();
      }}
    />
  );
}

/** Step 4: the same safety check as `shift.open`, for the new motorcycle. */
export function ChecklistStep({ model }: { readonly model: ChangeModel }) {
  const t = useT();
  if (!model.draft) return null;
  const hasSevere = model.draft.checks.some((check) => check.result === "severe");
  return (
    <ChangeFrame model={model} step="checklist" footer={<ChecklistFooter model={model} />}>
      <StepQuestion
        title={t("motoChange.checklist.question")}
        hint={t("motoChange.checklist.hint")}
      />
      <ChecklistItems model={model} />
      {hasSevere ? <InfoNotice tone="danger" message={t("motoChange.warn.severe")} /> : null}
    </ChangeFrame>
  );
}
