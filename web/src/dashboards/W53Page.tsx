import { useTranslation } from "react-i18next";
import { DashboardMeta } from "@/components/kit/DashboardMeta";
import { DashboardPage } from "@/components/kit/DashboardPage";
import { useW53Page } from "./use-w53-page";
import { W53FilterBar } from "./W53FilterBar";
import { W53Results } from "./W53Results";

/** W53: laboratory counts and the backend's weekly block read model. */
export function W53Page() {
  const { t } = useTranslation();
  const page = useW53Page();
  return (
    <DashboardPage
      title={t("analytics.dashboards.entomology.title")}
      description={t("analytics.w53.description")}
      meta={<DashboardMeta cutoff={page.query.data?.cutoff} />}
      filters={<W53FilterBar filters={page.filters} onChange={page.change} />}
    >
      <W53Results {...page} />
    </DashboardPage>
  );
}
