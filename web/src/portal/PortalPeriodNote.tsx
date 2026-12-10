import { CalendarRange } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PortalPeriodData } from "./portal-data";
import { usePortalPeriodText } from "./use-portal-period-text";

/** The period the figures cover, next to the cut-off date. */
export function PortalPeriodNote({ period }: { period: PortalPeriodData }) {
  const { t } = useTranslation();
  const periodText = usePortalPeriodText();
  return (
    <p className="m-0 inline-flex w-max items-center gap-2 rounded-full bg-tint px-3 py-1 text-label font-semibold text-action-strong">
      <CalendarRange aria-hidden="true" className="size-4" />
      {t("portal.period.label", { period: periodText(period) })}
    </p>
  );
}
