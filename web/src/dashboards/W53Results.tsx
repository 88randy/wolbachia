import { useTranslation } from "react-i18next";
import { DashboardLoadState } from "@/components/kit/DashboardLoadState";
import { ErrorState } from "../ui/ErrorState";
import { Refreshing } from "../ui/Refreshing";
import { W53BlocksCard } from "./W53BlocksCard";
import { W53Summary } from "./W53Summary";
import { W53WeekNotes } from "./W53WeekNotes";
import type { useW53Page } from "./use-w53-page";

export function W53Results({ query, filters, change }: ReturnType<typeof useW53Page>) {
  const { t } = useTranslation();
  const retry = () => {
    void query.refetch();
  };
  if (!query.data) return <DashboardLoadState isError={query.isError} retry={retry} figures={6} />;
  return (
    <>
      {query.isFetching && <Refreshing />}
      {query.isError && <ErrorState message={t("analytics.state.loadError")} onRetry={retry} />}
      <W53WeekNotes dashboard={query.data} />
      <W53Summary
        totals={query.data.totals}
        previous={query.data.previous_totals}
        week={query.data.week}
      />
      <W53BlocksCard
        blocks={query.data.blocks}
        page={filters.page}
        onPage={(page) => {
          change({ ...filters, page });
        }}
      />
    </>
  );
}
