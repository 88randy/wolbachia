import { useTranslation } from "react-i18next";
import { DashboardLoadState } from "@/components/kit/DashboardLoadState";
import { Grid } from "@/components/kit/Grid";
import { HiddenByQaNote } from "@/components/kit/HiddenByQaNote";
import { ErrorState } from "../ui/ErrorState";
import { Refreshing } from "../ui/Refreshing";
import { W53BlocksCard } from "./W53BlocksCard";
import { W53Breakdown } from "./W53Breakdown";
import { W53Summary } from "./W53Summary";
import { W53Trend } from "./W53Trend";
import { W53WeekNotes } from "./W53WeekNotes";
import type { useW53Page } from "./use-w53-page";

/** Notices, figures, then trend and block heat map side by side, then the area breakdown. */
export function W53Results({ query, filters, change, groups }: ReturnType<typeof useW53Page>) {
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
      <HiddenByQaNote count={query.data.hidden_by_qa_count} />
      <Grid columns={2}>
        <W53Trend trend={query.data.trend} />
        <W53BlocksCard blocks={query.data.blocks} filters={filters} change={change} />
      </Grid>
      <W53Breakdown
        breakdown={query.data.breakdown}
        filters={filters}
        groups={groups}
        change={change}
      />
    </>
  );
}
