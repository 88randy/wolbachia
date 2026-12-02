import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../../format/use-format-date-time";

/**
 * The title-row meta of a dashboard: "Datos al …", a page-wide note said once (e.g. the period is
 * partial) and optional links.
 */
export function DashboardMeta({
  cutoff,
  note,
  children,
}: {
  cutoff?: string;
  note?: string | false;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-caption text-ink-2 empty:hidden">
      {cutoff && <span>{t("analytics.cutoff", { date: format(cutoff) })}</span>}
      {note && <span className="font-medium text-ink">{note}</span>}
      {children}
    </div>
  );
}
