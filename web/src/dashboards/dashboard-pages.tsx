import { useTranslation } from "react-i18next";
import { DashboardPage } from "./DashboardPage";
import { InlineNotice } from "../ui/InlineNotice";

/** W55 Operations dashboard: coverage, tasks, incidents and fuel. */
export function W55Page() {
  const { t } = useTranslation();
  return (
    <DashboardPage
      kind="operations"
      title={t("analytics.dashboards.operations.title")}
      description={t("analytics.dashboards.operations.description")}
      defaultPeriod="4w"
      notice={
        <InlineNotice tone="info">
          <p>{t("analytics.w55.contractLimit")}</p>
        </InlineNotice>
      }
    />
  );
}
