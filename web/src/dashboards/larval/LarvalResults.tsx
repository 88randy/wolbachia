import type { UseQueryResult } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ChartSection } from "@/components/kit/ChartSection";
import { DashboardLoadState } from "@/components/kit/DashboardLoadState";
import { FigureRow } from "@/components/kit/FigureRow";
import { LARVAL_METRICS } from "../../lab/larval/larval-query";
import { ErrorState } from "../../ui/ErrorState";
import { InlineNotice } from "../../ui/InlineNotice";
import { Refreshing } from "../../ui/Refreshing";
import { LarvalFigureTile } from "./LarvalFigureTile";
import type { LarvalDashboard } from "./larval-dashboard-query";
import { useLarvalSeriesTable } from "./use-larval-series-table";

function LarvalSeries({ series }: Pick<LarvalDashboard, "series">) {
  const { t } = useTranslation();
  const table = useLarvalSeriesTable(series);
  return (
    <ChartSection title={t("larval.dashboard.seriesTitle")} table={table}>
      {series.length === 0 && <InlineNotice>{t("larval.dashboard.empty")}</InlineNotice>}
    </ChartSection>
  );
}

/** Index tiles first, then the series as a table (the series has no drawing, only its rows). */
export function LarvalResults({ query }: { query: UseQueryResult<LarvalDashboard> }) {
  const { t } = useTranslation();
  const retry = () => {
    void query.refetch();
  };
  if (!query.data) return <DashboardLoadState isError={query.isError} retry={retry} figures={5} />;
  const { figures, series, module } = query.data;
  return (
    <>
      {query.isFetching && <Refreshing />}
      {query.isError && <ErrorState message={t("analytics.state.loadError")} onRetry={retry} />}
      {!module.enabled && (
        <InlineNotice tone="warning">{t("larval.dashboard.moduleOff")}</InlineNotice>
      )}
      <FigureRow label={t("larval.dashboard.figures")}>
        {LARVAL_METRICS.map((metric) => (
          <LarvalFigureTile key={metric} metric={metric} figure={figures[metric]} />
        ))}
      </FigureRow>
      <LarvalSeries series={series} />
    </>
  );
}
