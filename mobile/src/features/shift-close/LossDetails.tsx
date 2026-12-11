import { Camera } from "lucide-react-native";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { ChoiceRow } from "../field-ui/ChoiceRow.tsx";
import { catalogLabel } from "../ovitrap-check/labels.ts";
import { ShiftField } from "../shift-open/ShiftField.tsx";
import type { StepProps } from "./close-steps.ts";
import type { ReconcileDraft } from "./domain.ts";
import type { Shrinkage } from "./supply-line.ts";

interface Props {
  readonly model: StepProps["model"];
  readonly supply: ReconcileDraft;
  readonly lost: Shrinkage;
  readonly setLost: (patch: Partial<Shrinkage>) => void;
}

function LossReasons({ model, lost, setLost }: Omit<Props, "supply">) {
  const locale = useLocale();
  return (
    <>
      {(model.state?.reasons ?? []).map((item) => (
        <ChoiceRow
          key={item.code}
          label={catalogLabel(item, locale)}
          isSelected={lost.reasonCode === item.code}
          onPress={() => {
            setLost({ reasonCode: item.code });
          }}
        />
      ))}
    </>
  );
}

/** Why something was lost or damaged, in words, plus a photo of it. */
export function LossDetails({ model, supply, lost, setLost }: Props) {
  const t = useT();
  return (
    <>
      <AppText variant="bodyStrong">{t("field.close.lostWhy")}</AppText>
      <LossReasons model={model} lost={lost} setLost={setLost} />
      <ShiftField
        label={t("field.close.lostDetail")}
        value={lost.reason}
        onChange={(reason) => {
          setLost({ reason });
        }}
      />
      <SecondaryButton
        icon={Camera}
        label={t(supply.photos?.length ? "field.open.photoAgain" : "field.open.photoTake")}
        disabled={model.isBusy}
        onPress={() => {
          model.capturePhoto(supply.eventId);
        }}
      />
    </>
  );
}
