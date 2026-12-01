import { Bike } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { StepQuestion } from "../field-ui/StepQuestion.tsx";
import { ShiftField } from "../shift-open/ShiftField.tsx";
import { ChangeFrame } from "./ChangeFrame.tsx";
import { NextButton } from "./NextButton.tsx";
import { ReasonOptions } from "./ReasonOptions.tsx";
import type { ChangeModel } from "./use-motorcycle-change.ts";

function ReasonFooter({ model }: { readonly model: ChangeModel }) {
  const t = useT();
  const { goBack } = useNavigation();
  return (
    <>
      <NextButton model={model} step="reason" />
      <SecondaryButton
        icon={Bike}
        label={t("motoChange.action.discard")}
        disabled={model.isBusy}
        onPress={() => {
          void model.discard().then((isDone) => {
            if (isDone) goBack();
          });
        }}
      />
    </>
  );
}

/** Step 1: the reason comes from the downloaded `motorcycle-change-reason` list; "other" needs a note. */
export function ReasonStep({ model }: { readonly model: ChangeModel }) {
  const t = useT();
  const { draft } = model;
  const reasons = model.state?.catalog?.changeReasons;
  const reason = reasons?.find((item) => item.code === draft?.reasonCode);
  if (!draft) return null;
  return (
    <ChangeFrame model={model} step="reason" footer={<ReasonFooter model={model} />}>
      <StepQuestion title={t("motoChange.reason.question")} hint={t("motoChange.reason.hint")} />
      <ReasonOptions model={model} />
      {reason ? (
        <ShiftField
          label={t(reason.is_other ? "motoChange.field.note" : "motoChange.field.noteOptional")}
          value={draft.note}
          onChange={(note) => {
            model.edit({ note });
          }}
        />
      ) : null}
    </ChangeFrame>
  );
}
