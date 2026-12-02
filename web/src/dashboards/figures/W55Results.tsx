import type { UseQueryResult } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { DashboardLoadState } from "@/components/kit/DashboardLoadState";
import { FigureRow } from "@/components/kit/FigureRow";
import { FigureUnavailableRow } from "@/components/kit/FigureUnavailableRow";
import { ErrorState } from "../../ui/ErrorState";
import { Refreshing } from "../../ui/Refreshing";
import { OPERATIONS_METRICS } from "./figure-query";
import type { OperationsDashboard } from "./figure-query";
import { W55Kpi } from "./W55Kpi";

export function W55Results({ query }: { query: UseQueryResult<OperationsDashboard> }) {
  const { t } = useTranslation();
  const retry = () => {
    void query.refetch();
  };
  if (!query.data) return <DashboardLoadState isError={query.isError} retry={retry} figures={8} />;
  const { figures } = query.data;
  const tiles = OPERATIONS_METRICS.flatMap((metric) => {
    const figure = figures[metric];
    return figure
      ? [
          {
            missing: figure.value === null,
            tile: <W55Kpi key={metric} metric={metric} figure={figure} />,
          },
        ]
      : [];
  });
  const pick = (missing: boolean) =>
    tiles.filter((entry) => entry.missing === missing).map((entry) => entry.tile);
  return (
    <>
      {query.isFetching && <Refreshing />}
      {query.isError && <ErrorState message={t("analytics.state.loadError")} onRetry={retry} />}
      <FigureRow label={t("figures.w55.list")}>{pick(false)}</FigureRow>
      <FigureUnavailableRow label={t("figures.w55.unavailable")}>{pick(true)}</FigureUnavailableRow>
    </>
  );
}
