import { useTranslation } from "react-i18next";
import { DashboardLoadState } from "@/components/kit/DashboardLoadState";
import { EmptyState } from "../../ui/EmptyState";
import { ErrorState } from "../../ui/ErrorState";
import { Refreshing } from "../../ui/Refreshing";
import type { useW56Page } from "./use-w56-page";
import { W56Chart } from "./W56Chart";

type Page = ReturnType<typeof useW56Page>;

export function W56Results({ query, page, go }: Pick<Page, "query" | "page" | "go">) {
  const { t } = useTranslation();
  const retry = () => {
    void query.refetch();
  };
  const comparison = query.data;
  if (!comparison) return <DashboardLoadState isError={query.isError} retry={retry} figures={0} />;
  return (
    <>
      {query.isFetching && <Refreshing />}
      {query.isError && <ErrorState message={t("analytics.state.loadError")} onRetry={retry} />}
      {comparison.results.length === 0 ? (
        <EmptyState kind="noData" message={t("comparison.empty")} />
      ) : (
        <W56Chart comparison={comparison} page={page} go={go} />
      )}
    </>
  );
}
