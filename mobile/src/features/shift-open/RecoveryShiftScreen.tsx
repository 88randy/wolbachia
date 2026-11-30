import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { useOrganizationTimeZone } from "../../sync/use-organization-time-zone.ts";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { RecoveryFields } from "./RecoveryFields.tsx";
import { RecoveryContinueButton } from "./RecoveryContinueButton.tsx";
import { SaveFeedback } from "./SaveFeedback.tsx";
import type { OpenShiftSnapshot } from "./recovery-projection.ts";
import type { M04Model } from "./use-m-04.ts";
import { hasRecoveryOdometerWarning } from "./recovery-input.ts";

function useRecoveryNotice(shift: OpenShiftSnapshot | null | undefined): string {
  const t = useT(),
    locale = useLocale(),
    timeZone = useOrganizationTimeZone();
  if (!shift) return "";
  const date = new Intl.DateTimeFormat(locale, { timeZone, dateStyle: "medium" }).format(
    new Date(shift.opened_at_device),
  );
  return t("field.open.recoveryNotice", {
    code: shift.code,
    motorcycle: shift.motorcycle_code,
    date,
  });
}
/** Recovery closes the server's own shift before returning to the regular opening wizard. */
export function RecoveryShiftScreen({ model }: { readonly model: M04Model }) {
  const t = useT();
  const message = useRecoveryNotice(model.state?.recoveryShift);
  if (!model.state?.recoveryShift) return null;
  return (
    <ScreenScaffold
      header={<AppHeader title={t("field.open.recoveryTitle")} />}
      footer={<RecoveryContinueButton model={model} />}
    >
      <SaveFeedback model={model} />
      <InfoNotice tone="warning" message={message} />
      <InfoNotice message={t("field.open.recoveryHint")} />
      <AppText>
        {t("field.open.recoveryStart", { km: model.state.recoveryShift.current_start_km })}
      </AppText>
      <RecoveryFields model={model} />
      {hasRecoveryOdometerWarning(model.state) ? (
        <InfoNotice tone="warning" message={t("field.open.recoveryOdometerLow")} />
      ) : null}
    </ScreenScaffold>
  );
}
