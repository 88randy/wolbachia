import type { ReactNode } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { DashboardPage } from "@/components/kit/DashboardPage";
import { DrillBreadcrumb } from "./DrillBreadcrumb";
import { drillOriginSearch } from "./drilldown-search";
import styles from "./drilldown.module.css";

/** W53 drill-down pages: the dashboard frame without figures, with the trail and the way back. */
export function DrillFrame({
  title,
  week,
  children,
}: {
  title: string;
  week: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const search = useSearch({ strict: false });
  return (
    <DashboardPage
      title={title}
      description={week}
      meta={
        <Link
          to="/dashboards/entomology"
          search={drillOriginSearch(search, week)}
          className="inline-flex min-h-8 items-center text-label text-action-strong underline"
        >
          {t("analytics.w53.back")}
        </Link>
      }
      filters={<DrillBreadcrumb week={week} />}
    >
      <div className={styles.tables}>{children}</div>
    </DashboardPage>
  );
}
