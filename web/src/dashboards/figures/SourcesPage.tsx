/* eslint-disable max-lines-per-function -- presentational JSX of a dashboard; splitting it into one-use fragments would hurt readability. */
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { DashboardPage } from "@/components/kit/DashboardPage";
import { Section } from "@/components/kit/Section";
import { useApiClient } from "../../api/ApiClientProvider";
import { useSessionIdentity } from "../../session/use-session-identity";
import { EmptyState } from "../../ui/EmptyState";
import { ErrorState } from "../../ui/ErrorState";
import { Refreshing } from "../../ui/Refreshing";
import { TableSkeleton } from "../../ui/TableSkeleton";
import { W53BlockPager } from "../W53BlockPager";
import { readSourceRequest, sourcesOptions } from "./sources-query";
import type { SourceRequest } from "./sources-query";
import { SourcesTable } from "./SourcesTable";

function SourcesBody({ request }: { request: SourceRequest }) {
  const { t } = useTranslation();
  const client = useApiClient();
  const identity = useSessionIdentity();
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const query = useQuery(sourcesOptions(client, identity, request));
  const retry = () => void query.refetch();
  if (query.isError) return <ErrorState message={t("figures.sources.error")} onRetry={retry} />;
  if (!query.data) return <TableSkeleton />;
  if (query.data.rows.length === 0)
    return <EmptyState kind="noData" message={t("figures.sources.empty")} />;
  return (
    <>
      {query.isFetching && <Refreshing />}
      <p className="m-0 mb-3 text-label text-ink-2">
        {t("figures.sources.count")}{" "}
        <span className="font-mono tabular-nums">{query.data.count}</span>
      </p>
      <SourcesTable endpoint={request.endpoint} page={query.data} />
      <W53BlockPager
        blocks={query.data}
        page={request.page}
        onPage={(page) => {
          void navigate({
            to: "/dashboards/operations/sources",
            search: { ...search, page: String(page) },
          });
        }}
      />
    </>
  );
}

/** W55 drill-down: the exact records behind a figure, read from its own source list. */
export function SourcesPage() {
  const { t } = useTranslation();
  const request = readSourceRequest(useSearch({ strict: false }));
  return (
    <DashboardPage
      title={t("figures.sources.title")}
      description={t("figures.sources.description")}
      meta={
        <Link to="/dashboards/operations" className="text-label text-action underline">
          {t("figures.sources.back")}
        </Link>
      }
    >
      <Section title={t("figures.sources.title")}>
        {request === null ? (
          <EmptyState kind="noData" message={t("figures.sources.invalid")} />
        ) : (
          <SourcesBody request={request} />
        )}
      </Section>
    </DashboardPage>
  );
}
