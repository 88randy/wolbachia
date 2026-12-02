import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { DashboardMeta } from "@/components/kit/DashboardMeta";
import { DashboardPage } from "@/components/kit/DashboardPage";
import { useApiClient } from "../../api/ApiClientProvider";
import { useSessionIdentity } from "../../session/use-session-identity";
import { W54FilterBar } from "../prevalence/W54FilterBar";
import { operationsOptions } from "./figure-query";
import { FIGURE_FILTER_OPTIONS, useFigureFilters } from "./use-figure-filters";
import { W55Missing } from "./W55Missing";
import { W55Results } from "./W55Results";

/** W55: operations figures with their denominators, reasons and source lists (no series yet). */
export function W55Page() {
  const { t } = useTranslation();
  const client = useApiClient();
  const identity = useSessionIdentity();
  const { filters, change, today } = useFigureFilters("/dashboards/operations");
  const query = useQuery(operationsOptions(client, identity, { filters, today }));
  const partial = Object.values(query.data?.figures ?? {}).some((figure) => figure.partial);
  return (
    <DashboardPage
      title={t("analytics.dashboards.operations.title")}
      description={t("analytics.dashboards.operations.description")}
      meta={
        <DashboardMeta cutoff={query.data?.cutoff} note={partial && t("figures.state.partial")}>
          <W55Missing figures={query.data?.figures} />
        </DashboardMeta>
      }
      filters={<W54FilterBar filters={filters} change={change} options={FIGURE_FILTER_OPTIONS} />}
    >
      <W55Results query={query} />
    </DashboardPage>
  );
}
