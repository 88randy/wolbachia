import { useTranslation } from "react-i18next";
import { InlineNotice } from "../../ui/InlineNotice";

/** Stable code of a recorded zone that is not a valid polygon (shown under the details). */
export const ZONE_INVALID_CODE = "permit_zone_invalid";

/** Notice for a malformed recorded zone: what happened, and the code in an expandable line. */
export function PermitZoneInvalid() {
  const { t } = useTranslation();
  return (
    <InlineNotice tone="warning">
      <p>{t("permits.zone.invalid")}</p>
      <details>
        <summary className="cursor-pointer text-xs font-semibold">
          {t("ui.actions.details")}
        </summary>
        <dl className="m-0 text-xs">
          <dt>{t("ui.details.code")}</dt>
          <dd className="m-0 font-mono">{ZONE_INVALID_CODE}</dd>
        </dl>
      </details>
    </InlineNotice>
  );
}
