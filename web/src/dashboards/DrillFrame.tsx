import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PageFrame } from "../components/templates/PageFrame";
import { PageHeader } from "../components/templates/PageHeader";
import { useDocumentTitle } from "../shell/use-document-title";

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
  useDocumentTitle(title);
  return (
    <PageFrame>
      <PageHeader title={title} description={week} />
      <Link
        to="/dashboards/entomology"
        search={{ week }}
        className="min-h-8 text-action-strong underline"
      >
        {t("analytics.w53.back")}
      </Link>
      {children}
    </PageFrame>
  );
}
