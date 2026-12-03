import { useTranslation } from "react-i18next";
import { DashboardMeta } from "@/components/kit/DashboardMeta";
import { DashboardPage } from "@/components/kit/DashboardPage";
import { useW54Page } from "./use-w54-page";
import { W54FilterBar } from "./W54FilterBar";
import { W54Results } from "./W54Results";

/** W54: authoritative prevalence figures and their independently permission-scoped cohorts. */
export function W54Page() {
  const { t } = useTranslation();
  const page = useW54Page();
  return (
    <DashboardPage
      title={t("analytics.dashboards.prevalence.title")}
      description={t("analytics.w54.description")}
      meta={
        <DashboardMeta
          cutoff={page.query.data?.cutoff}
          note={page.query.data?.metric.partial === true && t("analytics.w54.partialPeriod")}
        />
      }
      filters={<W54FilterBar filters={page.filters} change={page.change} />}
    >
      <W54Results {...page} />
    </DashboardPage>
  );
}
