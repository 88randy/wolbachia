import { useT } from "../../i18n/I18nProvider.tsx";
import { StepQuestion } from "../field-ui/StepQuestion.tsx";
import { ChangeFrame } from "./ChangeFrame.tsx";
import { NextButton } from "./NextButton.tsx";
import { OdometerFields } from "./OdometerFields.tsx";
import type { ChangeModel } from "./use-motorcycle-change.ts";

/** Step 3: both odometers; the old one can never end below where its use started. */
export function OdometerStep({ model }: { readonly model: ChangeModel }) {
  const t = useT();
  const { draft, state } = model;
  if (!draft || !state) return null;
  return (
    <ChangeFrame
      model={model}
      step="odometer"
      footer={<NextButton model={model} step="odometer" />}
    >
      <StepQuestion
        title={t("motoChange.odometer.question")}
        hint={t("motoChange.odometer.hint")}
      />
      <OdometerFields draft={draft} state={state} onEdit={model.edit} />
    </ChangeFrame>
  );
}
