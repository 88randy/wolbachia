import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { DashboardMeta } from "@/components/kit/DashboardMeta";
import { DashboardPage } from "@/components/kit/DashboardPage";
import { useApiClient } from "../../api/ApiClientProvider";
import { useSessionIdentity } from "../../session/use-session-identity";
import { FIGURES_PERIOD, useFigureFilters } from "../figures/use-figure-filters";
import { W54FilterBar } from "../prevalence/W54FilterBar";
import { LarvalCounts } from "./LarvalCounts";
import { LarvalResults } from "./LarvalResults";
import { larvalDashboardOptions } from "./larval-dashboard-query";

const FILTER_OPTIONS = { defaultPeriod: FIGURES_PERIOD, granularity: true } as const;

/**
 * Larval dashboard: the five indices of the period from the live (non-voided) surveys, the
 * period series as a table, and the link to the surveys behind them. Same filters as the other
 * dashboards; the figures and the cutoff are the API's.
 */
export function LarvalDashboardPage() {
  const { t } = useTranslation();
  const { filters, change, today } = useFigureFilters("/dashboards/larval");
  const query = useQuery(
    larvalDashboardOptions(useApiClient(), useSessionIdentity(), { filters, today }),
  );
  const data = query.data;
  return (
    <DashboardPage
      title={t("larval.dashboard.title")}
      description={t("larval.dashboard.description")}
      meta={
        <DashboardMeta cutoff={data?.cutoff}>
          {data && <LarvalCounts data={data} />}
          <Link to="/lab/larval-surveys" className="text-action underline">
            {t("larval.dashboard.openSurveys")}
          </Link>
        </DashboardMeta>
      }
      filters={<W54FilterBar filters={filters} change={change} options={FILTER_OPTIONS} />}
    >
      <LarvalResults query={query} />
    </DashboardPage>
  );
}
