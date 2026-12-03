import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useDrillBreadcrumbs } from "./use-drill-breadcrumbs";
import styles from "./drilldown.module.css";

export function DrillBreadcrumb({ week }: { week: string }) {
  const { t } = useTranslation();
  const { blockCode, crumbs } = useDrillBreadcrumbs(week);
  // A trail with only the current block repeats the title: show it once there are levels to go back to.
  if (!blockCode || crumbs.length < 2) return null;
  return (
    <nav aria-label={t("analytics.w53.breadcrumb")} className={styles.breadcrumb}>
      <ol className="m-0 flex list-none flex-wrap items-center gap-2 p-0 text-sm">
        {crumbs.map((crumb) => (
          <li key={crumb.label}>
            {crumb.search ? (
              <Link
                to="/dashboards/entomology/blocks/$blockCode"
                params={{ blockCode }}
                search={crumb.search}
                className="inline-flex min-h-8 items-center text-action-strong underline"
              >
                {crumb.label}
              </Link>
            ) : (
              <span aria-current="page">{crumb.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
