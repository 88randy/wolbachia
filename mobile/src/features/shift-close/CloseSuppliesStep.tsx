import { ArrowRight } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { StepQuestion } from "../field-ui/StepQuestion.tsx";
import { CloseFrame } from "./CloseFrame.tsx";
import { SupplyLine } from "./SupplyLine.tsx";
import type { StepProps } from "./close-steps.ts";
import { supplyLines } from "./supply-line.ts";

/** Step: leftovers to return and anything lost or damaged. Whole numbers use plus and minus. */
export function CloseSuppliesStep({ model, draft, step, onNext, onBack }: StepProps) {
  const t = useT();
  const lines = supplyLines(draft.supplies, model.state?.canReconcile);
  return (
    <CloseFrame
      step={step}
      onBack={onBack}
      hasError={model.hasError}
      footer={
        <PrimaryButton
          icon={ArrowRight}
          label={t("field.action.next")}
          disabled={model.isBusy}
          onPress={onNext}
        />
      }
    >
      <StepQuestion
        title={t("field.close.suppliesQuestion")}
        hint={t("field.close.suppliesHint")}
      />
      {lines.length === 0 ? <InfoNotice tone="info" message={t("field.close.noSupplies")} /> : null}
      {lines.map((line, index) => (
        <SupplyLine key={line.lineId} model={model} draft={draft} line={line} index={index} />
      ))}
    </CloseFrame>
  );
}
