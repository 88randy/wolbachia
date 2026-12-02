import { useTranslation } from "react-i18next";
import { DashboardLoadState } from "@/components/kit/DashboardLoadState";
import { ErrorState } from "../../ui/ErrorState";
import { EmptyState } from "../../ui/EmptyState";
import { InlineNotice } from "../../ui/InlineNotice";
import { Refreshing } from "../../ui/Refreshing";
import type { useW54Page } from "./use-w54-page";
import { W54Summary } from "./W54Summary";
import { W54Trend } from "./W54Trend";
import { W54Exclusions } from "./W54Exclusions";

export function W54Results({ query, filters }: ReturnType<typeof useW54Page>) {
  const { t } = useTranslation();
  const retry = () => {
    void query.refetch();
  };
  if (!query.data) return <DashboardLoadState isError={query.isError} retry={retry} figures={6} />;
  return (
    <>
      {query.isFetching && <Refreshing />}
      {query.isError && <ErrorState message={t("analytics.state.loadError")} onRetry={retry} />}
      <InlineNotice tone="info">
        <p>{t("analytics.w54.contextGap")}</p>
      </InlineNotice>
      <W54Summary metric={query.data.metric} />
      {query.data.series.length === 0 ? (
        <EmptyState kind="noResults" message={t("analytics.chart.empty")} />
      ) : (
        <W54Trend dashboard={query.data} granularity={filters.granularity} />
      )}
      <W54Exclusions metric={query.data.metric} />
    </>
  );
}
