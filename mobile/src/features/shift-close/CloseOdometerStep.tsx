import { Flag } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { StepQuestion } from "../field-ui/StepQuestion.tsx";
import { ShiftField } from "../shift-open/ShiftField.tsx";
import { CloseFrame } from "./CloseFrame.tsx";
import { useCurrentUse } from "../shift-open/use-current-use.ts";
import type { StepProps } from "./close-steps.ts";
import { isBelowUseStart } from "./close-odometer.ts";

function OdometerQuestion() {
  const t = useT();
  const use = useCurrentUse();
  return (
    <StepQuestion
      title={t("field.close.odometerQuestion")}
      hint={
        use?.code ? t("motoChange.close.hint", { code: use.code }) : t("field.close.odometerHint")
      }
    />
  );
}

function OdometerFields({ model, draft }: Pick<StepProps, "model" | "draft">) {
  const t = useT();
  const use = useCurrentUse();
  const isLow = isBelowUseStart(draft.odometer, use?.startKm ?? Number.NaN);
  return (
    <>
      <OdometerQuestion />
      <ShiftField
        label={
          use?.code ? t("motoChange.field.fromKm", { code: use.code }) : t("field.open.odometerKm")
        }
        value={draft.odometer}
        numeric
        disabled={model.isBusy}
        onChange={(odometer) => {
          model.edit({ odometer });
        }}
      />
      {isLow ? <InfoNotice tone="warning" message={t("field.open.odometerLow")} /> : null}
      <ShiftField
        label={t("field.open.noteOptional")}
        value={draft.note}
        disabled={model.isBusy}
        onChange={(note) => {
          model.edit({ note });
        }}
      />
    </>
  );
}

/** Last step: the kilometers at the end, then "Cerrar jornada". */
export function CloseOdometerStep({ model, draft, step, onBack }: StepProps) {
  const t = useT();
  return (
    <CloseFrame
      step={step}
      onBack={onBack}
      hasError={model.hasError}
      footer={
        <PrimaryButton
          icon={Flag}
          label={t("field.close.finish")}
          isLoading={model.isBusy}
          disabled={model.isBusy || !/^\d+$/.test(draft.odometer)}
          onPress={() => {
            void model.run(() => model.service.close());
          }}
        />
      }
    >
      <OdometerFields model={model} draft={draft} />
    </CloseFrame>
  );
}
