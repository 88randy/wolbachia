import type { ReactNode } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PageFrame } from "../components/templates/PageFrame";
import { PageHeader } from "../components/templates/PageHeader";
import { useDocumentTitle } from "../shell/use-document-title";
import { DrillBreadcrumb } from "./DrillBreadcrumb";
import { drillOriginSearch } from "./drilldown-search";
import styles from "./drilldown.module.css";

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
  useDocumentTitle(title);
  return (
    <PageFrame>
      <DrillBreadcrumb week={week} />
      <PageHeader title={title} description={week} />
      <Link
        to="/dashboards/entomology"
        search={drillOriginSearch(search, week)}
        className="min-h-8 text-action-strong underline"
      >
        {t("analytics.w53.back")}
      </Link>
      <div className={styles.tables}>{children}</div>
    </PageFrame>
  );
}
