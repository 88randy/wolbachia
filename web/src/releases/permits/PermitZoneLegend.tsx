import { useTranslation } from "react-i18next";
import { StatusPill } from "../../ui/StatusPill";
import { isBlocked, STATUS_TONE } from "./permit-status";
import type { PermitStatus } from "./permit-status";
import styles from "./permits.module.css";

/** Legend of the zone outline: color (status tone) + pattern (solid or dashed) + the status text. */
export function PermitZoneLegend({ status }: { status: PermitStatus }) {
  const { t } = useTranslation();
  const blocked = isBlocked(status);
  return (
    <p className="m-0 flex flex-wrap items-center gap-2 text-xs text-ink-2">
      <StatusPill tone={STATUS_TONE[status]}>
        <span aria-hidden="true" className={blocked ? styles.swatchDashed : styles.swatchSolid} />
        {t(`permits.status.${status}`)}
      </StatusPill>
      {t(blocked ? "permits.zone.legendDashed" : "permits.zone.legendSolid")}
    </p>
  );
}
