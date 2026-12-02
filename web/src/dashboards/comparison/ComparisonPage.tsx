/* eslint-disable max-lines-per-function -- presentational JSX of a dashboard; splitting it into one-use fragments would hurt readability. */
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { DashboardLoadState } from "@/components/kit/DashboardLoadState";
import { DashboardMeta } from "@/components/kit/DashboardMeta";
import { DashboardPage } from "@/components/kit/DashboardPage";
import { useApiClient } from "../../api/ApiClientProvider";
import { FilterBar } from "../../data-table/FilterBar";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import { useFormatCalendarDate } from "../../format/use-formatters";
import { can } from "../../session/can";
import { useMe } from "../../session/use-me";
import { useSessionIdentity } from "../../session/use-session-identity";
import { InlineNotice } from "../../ui/InlineNotice";
import { Refreshing } from "../../ui/Refreshing";
import {
  INDICATOR_PERMISSION,
  INDICATORS,
  comparisonOptions,
  comparisonTable,
  requestOf,
} from "./comparison-query";
import { LaboratoryChart } from "./LaboratoryChart";

function useLaboratoryComparison() {
  const me = useMe();
  const client = useApiClient();
  const identity = useSessionIdentity();
  const allowed = useMemo(
    () => INDICATORS.filter((indicator) => can(me, INDICATOR_PERMISSION[indicator])),
    [me],
  );
  const table = useMemo(() => comparisonTable(allowed), [allowed]);
  const controller = useTableUrlState(table);
  const request = requestOf(controller.state, allowed);
  const query = useQuery({
    ...comparisonOptions(client, identity, request),
    enabled: identity.isSettled && allowed.length > 0,
  });
  return { controller, request, query };
}

/** W56 laboratory indicators (legacy `/analytics/comparison/`): bars and the same data as a table. */
export function LaboratoryComparisonPage() {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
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
        <>
          <LaboratoryChart comparison={comparison} request={request} />
          <InlineNotice tone="info">
            <p>
              {t("comparison.note", {
                from: formatDay(comparison.previous_from),
                to: formatDay(comparison.previous_to),
              })}
            </p>
          </InlineNotice>
        </>
      )}
    </DashboardPage>
  );
}
