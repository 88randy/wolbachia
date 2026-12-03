import { useTranslation } from "react-i18next";
import { DashboardLoadState } from "@/components/kit/DashboardLoadState";
import { DashboardMeta } from "@/components/kit/DashboardMeta";
import { DashboardPage } from "@/components/kit/DashboardPage";
import { FilterBar } from "../../data-table/FilterBar";
import { InlineNotice } from "../../ui/InlineNotice";
import { Refreshing } from "../../ui/Refreshing";
import { LaboratoryChart } from "./LaboratoryChart";
import { useLaboratoryComparison } from "./use-laboratory-comparison";

/** W56 laboratory indicators (legacy `/analytics/comparison/`): bars and the same data as a table. */
export function LaboratoryComparisonPage() {
  const { t } = useTranslation();
  const { controller, request, query } = useLaboratoryComparison();
  const comparison = query.data;
  return (
    <DashboardPage
      title={t("comparison.title")}
      description={t("comparison.description")}
      meta={<DashboardMeta cutoff={comparison?.cutoff} />}
      filters={<FilterBar controller={controller} />}
    >
      <InlineNotice tone="info">
        <p>{t("comparison.state.contractLimit")}</p>
      </InlineNotice>
      {query.isFetching && comparison && <Refreshing />}
      {comparison === undefined ? (
        <DashboardLoadState
          isError={query.isError}
          retry={() => void query.refetch()}
          figures={0}
        />
      ) : (
        <LaboratoryChart comparison={comparison} request={request} />
      )}
    </DashboardPage>
  );
}
