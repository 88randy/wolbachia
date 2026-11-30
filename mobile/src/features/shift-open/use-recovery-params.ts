import { useLocale } from "../../i18n/I18nProvider.tsx";
import { useOrganizationTimeZone } from "../../sync/use-organization-time-zone.ts";
import type { TranslateParams } from "../../i18n/translate.ts";
import type { OpenShiftSnapshot } from "./recovery-projection.ts";

/** The downloaded shift's identity and opening date, formatted in the organization's zone. */
export function useRecoveryParams(
  shift: OpenShiftSnapshot | null | undefined,
): TranslateParams | undefined {
  const locale = useLocale(),
    timeZone = useOrganizationTimeZone();
  if (!shift) return undefined;
  const date = new Intl.DateTimeFormat(locale, { timeZone, dateStyle: "medium" }).format(
    new Date(shift.opened_at_device),
  );
  return { code: shift.code, motorcycle: shift.motorcycle_code, date };
}
