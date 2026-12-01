import { ArrowRight } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import type { ChangeStep } from "./domain.ts";
import type { ChangeModel } from "./use-motorcycle-change.ts";

/** "Siguiente"; while the step is incomplete it is disabled and says the real reason. */
export function NextButton({
  model,
  step,
}: {
  readonly model: ChangeModel;
  readonly step: ChangeStep;
}) {
  const t = useT();
  const issue = model.issueOf(step);
  return (
    <PrimaryButton
      icon={ArrowRight}
      label={t("field.action.next")}
      disabled={model.isBusy || issue !== null}
      disabledReason={issue === null ? undefined : t(`motoChange.issue.${issue}`)}
      onPress={model.next}
    />
  );
}
