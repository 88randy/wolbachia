import { ArrowRight, X } from "lucide-react-native";
import { View } from "react-native";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { scheduledWeekday } from "../day/task-timing.ts";
import type { EarlyReason } from "../ovitrap-check/types.ts";
import { EarlyReasonPicker, canContinueEarly } from "./EarlyReasonPicker.tsx";
import type { FutureTaskWarning } from "./future-task.ts";

/**
 * An informative exception warning: the courier says why (#391) and the office reviews the
 * capture; capture and lifecycle rules remain unchanged.
 */
export function FutureTaskNotice(props: {
  readonly warning: FutureTaskWarning;
  readonly reason: EarlyReason;
  readonly onReasonChange: (reason: EarlyReason) => void;
  readonly onContinue: () => void;
  readonly onCancel: () => void;
}) {
  const { warning, reason } = props;
  const t = useT();
  const day = scheduledWeekday(warning.dueDate, useLocale());
  return (
    <View className="gap-3">
      <InfoNotice tone="warning" message={t("field.scan.earlyWarning", { day })} />
      {warning.reasons.length > 0 ? (
        <EarlyReasonPicker
          reasons={warning.reasons}
          reason={reason}
          onChange={props.onReasonChange}
        />
      ) : null}
      <PrimaryButton
        icon={ArrowRight}
        label={t("field.scan.continue")}
        disabled={!canContinueEarly(warning.reasons, reason)}
        onPress={props.onContinue}
      />
      <SecondaryButton icon={X} label={t("field.action.cancel")} onPress={props.onCancel} />
    </View>
  );
}
