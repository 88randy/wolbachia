import { useT } from "../../i18n/I18nProvider.tsx";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { RecoveryFields } from "./RecoveryFields.tsx";
import { RecoveryContinueButton } from "./RecoveryContinueButton.tsx";
import { SaveFeedback } from "./SaveFeedback.tsx";
import type { M04Model } from "./use-m-04.ts";
import { hasRecoveryOdometerWarning } from "./recovery-input.ts";
import { useRecoveryParams } from "./use-recovery-params.ts";
/** Recovery closes the server's own shift before returning to the regular opening wizard. */
export function RecoveryShiftScreen({ model }: { readonly model: M04Model }) {
  const t = useT();
  const params = useRecoveryParams(model.state?.recoveryShift);
  if (!model.state?.recoveryShift) return null;
  return (
    <ScreenScaffold
      header={<AppHeader title={t("field.open.recoveryTitle")} />}
      footer={<RecoveryContinueButton model={model} />}
    >
      <SaveFeedback model={model} />
      <InfoNotice tone="warning" message={t("field.open.recoveryNotice", params)} />
      <InfoNotice message={t("field.open.recoveryHint")} />
      <AppText>
        {t("field.open.recoveryStart", { km: model.state.recoveryShift.current_start_km })}
      </AppText>
      {model.state.recoveryParked ? (
        <InfoNotice tone="warning" message={t("field.open.recoveryParked")} />
      ) : null}
      <RecoveryFields model={model} />
      {hasRecoveryOdometerWarning(model.state) ? (
        <InfoNotice tone="warning" message={t("field.open.recoveryOdometerLow")} />
      ) : null}
    </ScreenScaffold>
  );
}
