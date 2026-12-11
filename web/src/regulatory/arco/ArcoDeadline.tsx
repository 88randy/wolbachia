import { useTranslation } from "react-i18next";
import { StatusPill } from "../../ui/StatusPill";
import type { Tone } from "../../ui/tone";

const WARNING_DAYS = 7;
const CRITICAL_DAYS = 3;

function toneOf(days: number): Tone {
  if (days <= CRITICAL_DAYS) return "critical";
  return days <= WARNING_DAYS ? "warning" : "success";
}

/**
 * Remaining business days of the active clock, as the server counts them (weekends and the
 * organization's holidays skipped): a colored pill that always says the number in words. `null`
 * means closed, or a calendar year is missing so the server cannot count.
 */
export function ArcoDeadline({ remainingDays }: { remainingDays: number | null | undefined }) {
  const { t } = useTranslation();
  if (remainingDays === null || remainingDays === undefined)
    return <StatusPill tone="neutral">{t("regulatory.arco.closed")}</StatusPill>;
  const text =
    remainingDays < 0
      ? t("regulatory.arco.overdue", { count: -remainingDays })
      : remainingDays === 0
        ? t("regulatory.arco.dueToday")
        : t("regulatory.arco.daysLeft", { count: remainingDays });
  return <StatusPill tone={toneOf(remainingDays)}>{text}</StatusPill>;
}
