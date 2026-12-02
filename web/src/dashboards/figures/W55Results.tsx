import type { UseQueryResult } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../../ui/ErrorState";
import { Refreshing } from "../../ui/Refreshing";
import { W53LoadState } from "../W53LoadState";
import { OPERATIONS_METRICS } from "./figure-query";
import type { OperationsDashboard } from "./figure-query";
import { W55Kpi } from "./W55Kpi";

export function W55Results({ query }: { query: UseQueryResult<OperationsDashboard> }) {
  const { t } = useTranslation();
  const retry = () => {
    void query.refetch();
  };
  if (!query.data) return <W53LoadState isError={query.isError} retry={retry} />;
  const figures = query.data.figures;
  return (
    <>
      {query.isFetching && <Refreshing />}
      {query.isError && <ErrorState message={t("analytics.state.loadError")} onRetry={retry} />}
      <ul
        aria-label={t("figures.w55.list")}
        className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-4 p-0"
      >
        {OPERATIONS_METRICS.flatMap((metric) => {
          const figure = figures[metric];
          return figure ? [<W55Kpi key={metric} metric={metric} figure={figure} />] : [];
        })}
      </ul>
    </>
  );
}
