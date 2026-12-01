import { useT } from "../../i18n/I18nProvider.tsx";
import { ShiftField } from "./ShiftField.tsx";
import { recoveryInput } from "./recovery-input.ts";
import type { M04Model } from "./use-m-04.ts";

export function RecoveryFields({ model }: { readonly model: M04Model }) {
  const t = useT();
  if (!model.state) return null;
  const fields = recoveryInput(model.state);
  return (
    <>
      <ShiftField
        label={t("field.open.recoveryOdometer")}
        value={fields.odometer}
        numeric
        disabled={model.isBusy || Boolean(model.state.recoveryParked)}
        onChange={(odometer) => {
          model.editRecovery({ odometer });
        }}
      />
      <ShiftField
        label={t("field.open.noteOptional")}
        value={fields.note}
        disabled={model.isBusy || Boolean(model.state.recoveryParked)}
        onChange={(note) => {
          model.editRecovery({ note });
        }}
      />
    </>
  );
}
