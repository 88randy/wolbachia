import { Check } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { saveIssue } from "./domain.ts";
import type { ChangeModel } from "./use-motorcycle-change.ts";

interface Props {
  readonly model: ChangeModel;
  /** Why saving must wait for something outside the change itself (the breakdown report). */
  readonly extraReason?: string | undefined;
  readonly onSave: () => void;
}

/** "Guardar cambio": enabled only when every step is complete; otherwise it says what is missing. */
export function SaveButton({ model, extraReason, onSave }: Props) {
  const t = useT();
  const { draft, state } = model;
  const issue =
    draft && state
      ? saveIssue({ draft, catalog: state.catalog, current: state.current, startKm: state.startKm })
      : null;
  const reason = issue === null ? extraReason : t(`motoChange.issue.${issue}`);
  return (
    <PrimaryButton
      icon={Check}
      label={t("motoChange.action.save")}
      isLoading={model.isBusy}
      disabled={model.isBusy || reason !== undefined}
      disabledReason={reason}
      onPress={onSave}
    />
  );
}
