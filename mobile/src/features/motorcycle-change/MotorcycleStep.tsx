import { useT } from "../../i18n/I18nProvider.tsx";
import { StepQuestion } from "../field-ui/StepQuestion.tsx";
import { ChangeFrame } from "./ChangeFrame.tsx";
import { MotorcyclePicker } from "./MotorcyclePicker.tsx";
import { NextButton } from "./NextButton.tsx";
import type { ChangeModel } from "./use-motorcycle-change.ts";

/** Step 2: pick the replacement from the downloaded fleet. */
export function MotorcycleStep({ model }: { readonly model: ChangeModel }) {
  const t = useT();
  if (!model.draft || !model.state) return null;
  return (
    <ChangeFrame
      model={model}
      step="motorcycle"
      footer={<NextButton model={model} step="motorcycle" />}
    >
      <StepQuestion
        title={t("motoChange.motorcycle.question")}
        hint={t("motoChange.motorcycle.hint", { code: model.state.current })}
      />
      <MotorcyclePicker model={model} />
    </ChangeFrame>
  );
}
