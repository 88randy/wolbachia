import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";

/** Hint that the table lists the same vertices, and a keyboard-reachable way back to the zone. */
export function PermitZoneRecenter({ onRecenter }: { onRecenter: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="m-0 text-xs text-ink-2">{t("permits.zone.viewHint")}</p>
      <Button variant="tertiary" size="sm" onClick={onRecenter}>
        {t("permits.zone.recenter")}
      </Button>
    </div>
  );
}
