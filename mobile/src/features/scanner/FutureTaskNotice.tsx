import { ArrowRight, X } from "lucide-react-native";
import { View } from "react-native";
import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { scheduledWeekday } from "../day/task-timing.ts";
import type { FutureTaskWarning } from "./future-task.ts";

/** An informative exception warning; capture and lifecycle rules remain unchanged. */
export function FutureTaskNotice({
  warning,
  onContinue,
  onCancel,
}: {
  readonly warning: FutureTaskWarning;
  readonly onContinue: () => void;
  readonly onCancel: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  return (
    <View className="gap-3">
      <InfoNotice
        tone="warning"
        message={t("field.scan.earlyWarning", { day: scheduledWeekday(warning.dueDate, locale) })}
      />
      <PrimaryButton icon={ArrowRight} label={t("field.scan.continue")} onPress={onContinue} />
      <SecondaryButton icon={X} label={t("field.action.cancel")} onPress={onCancel} />
    </View>
  );
}
