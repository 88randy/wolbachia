import { useTranslation } from "react-i18next";
import { DashboardMeta } from "@/components/kit/DashboardMeta";
import { DashboardPage } from "@/components/kit/DashboardPage";
import { FigureUnavailable } from "@/components/kit/FigureUnavailable";
import { FigureUnavailableRow } from "@/components/kit/FigureUnavailableRow";
import { useW53Page } from "./use-w53-page";
import { W53DrillPanel } from "./W53DrillPanel";
import { W53FilterBar } from "./W53FilterBar";
import { W53Results } from "./W53Results";

/** W53: laboratory counts and the backend's weekly block read model, drilled in a side panel. */
export function W53Page() {
  const { t } = useTranslation();
  const page = useW53Page();
  return (
    <DashboardPage
      title={t("analytics.dashboards.entomology.title")}
      description={t("analytics.w53.description")}
      meta={
        <DashboardMeta cutoff={page.query.data?.cutoff}>
          {/* [PENDING] client: the lab IPO formula; no figure until it is confirmed. */}
          <FigureUnavailableRow label={t("analytics.w53.unavailable")}>
            <FigureUnavailable
              label={t("analytics.w53.ipo")}
              reason={t("analytics.w53.ipoPending")}
            />
          </FigureUnavailableRow>
        </DashboardMeta>
      }
      filters={<W53FilterBar filters={page.filters} onChange={page.change} />}
    >
      <W53Results {...page} />
      <W53DrillPanel />
    </DashboardPage>
  );
}
