import { ArrowRight } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { hasRecoveryOdometerWarning, recoveryInput } from "./recovery-input.ts";
import type { M04Model } from "./use-m-04.ts";

export function RecoveryContinueButton({ model }: { readonly model: M04Model }) {
  const t = useT();
  const odometer = model.state ? recoveryInput(model.state).odometer : "";
  const isReady = /^\d+$/.test(odometer) && Number.isSafeInteger(Number(odometer));
  const hasWarning = model.state ? hasRecoveryOdometerWarning(model.state) : false;
  return (
    <PrimaryButton
      icon={ArrowRight}
      label={t("field.open.recoveryContinue")}
      disabled={model.isBusy || !isReady || hasWarning}
      disabledReason={t(hasWarning ? "field.open.recoveryOdometerLow" : "field.hint.odometer")}
      isLoading={model.isBusy}
      onPress={() => {
        void model.recover();
      }}
    />
  );
}
