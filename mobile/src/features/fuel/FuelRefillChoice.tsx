import { Fuel, X } from "lucide-react-native";
import { View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { ChoiceButton } from "../../ui/ChoiceButton.tsx";
import type { M11Model } from "./use-m-11.ts";

function AnswerButton({
  model,
  answer,
  disabled,
}: {
  readonly model: M11Model;
  readonly answer: boolean;
  readonly disabled: boolean;
}) {
  const t = useT();
  return (
    <ChoiceButton
      label={t(answer ? "courier.choice.yes" : "courier.choice.no")}
      icon={answer ? Fuel : X}
      tone={answer ? "yes" : "no"}
      isSelected={model.state?.draft?.isFullRefill === answer}
      disabled={disabled}
      onPress={() => {
        model.edit("isFullRefill", answer);
      }}
    />
  );
}

/** "Full tank?": two big answers, the chosen one filled. */
export function FuelRefillChoice({ model }: { readonly model: M11Model }) {
  const t = useT();
  const draft = model.state?.draft;
  if (!draft) return null;
  const disabled = model.isBusy || !model.state?.ready || model.state.event !== null;
  return (
    <View className="gap-2">
      <AppText variant="bodyStrong">{t("mobile.fuel.fullRefill")}</AppText>
      <View className="flex-row gap-3">
        <AnswerButton model={model} answer disabled={disabled} />
        <AnswerButton model={model} answer={false} disabled={disabled} />
      </View>
    </View>
  );
}
