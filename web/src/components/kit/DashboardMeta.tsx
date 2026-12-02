import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../../format/use-format-date-time";

/** The title-row meta of a dashboard: "Datos al …" plus optional links. */
export function DashboardMeta({ cutoff, children }: { cutoff?: string; children?: ReactNode }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return (
    <span className="flex flex-wrap items-center gap-4 text-caption text-ink-2 empty:hidden">
      {cutoff && t("analytics.cutoff", { date: format(cutoff) })}
      {children}
    </span>
  );
}
