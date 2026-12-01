import { useTranslation } from "react-i18next";
import { ErrorState } from "../../ui/ErrorState";
import { InlineNotice } from "../../ui/InlineNotice";
import { Refreshing } from "../../ui/Refreshing";
import { W53LoadState } from "../W53LoadState";
import type { useW54Page } from "./use-w54-page";
import { W54Summary } from "./W54Summary";
import { W54Trend } from "./W54Trend";
import { W54Exclusions } from "./W54Exclusions";

export function W54Results({ query, filters }: ReturnType<typeof useW54Page>) {
  const { t } = useTranslation();
  const retry = () => {
    void query.refetch();
  };
  if (!query.data) return <W53LoadState isError={query.isError} retry={retry} />;
  return (
    <>
      {query.isFetching && <Refreshing />}
      {query.isError && <ErrorState message={t("analytics.state.loadError")} onRetry={retry} />}
      <W54Summary metric={query.data.metric} />
      <InlineNotice tone="info">
        <p>{t("analytics.w54.contextGap")}</p>
      </InlineNotice>
      <W54Trend dashboard={query.data} granularity={filters.granularity} />
      <W54Exclusions metric={query.data.metric} />
    </>
  );
}
