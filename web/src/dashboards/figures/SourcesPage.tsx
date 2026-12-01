/* eslint-disable max-lines-per-function -- presentational JSX of a screen; splitting it into one-use fragments would hurt readability. */
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { PageFrame } from "../../components/templates/PageFrame";
import { PageHeader } from "../../components/templates/PageHeader";
import { useSessionIdentity } from "../../session/use-session-identity";
import { useDocumentTitle } from "../../shell/use-document-title";
import { Card } from "../../ui/Card";
import { EmptyState } from "../../ui/EmptyState";
import { ErrorState } from "../../ui/ErrorState";
import { Refreshing } from "../../ui/Refreshing";
import { TableSkeleton } from "../../ui/TableSkeleton";
import { W53BlockPager } from "../W53BlockPager";
import { readSourceRequest, sourcesOptions } from "./sources-query";
import { SourcesTable } from "./SourcesTable";

/** W55 drill-down: the exact records behind a figure, read from its own source list. */
export function SourcesPage() {
  const { t } = useTranslation();
  const client = useApiClient();
  const identity = useSessionIdentity();
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const request = readSourceRequest(search);
  const query = useQuery(sourcesOptions(client, identity, request));
  useDocumentTitle(t("figures.sources.title"));
  return (
    <PageFrame>
      <PageHeader
        title={t("figures.sources.title")}
        description={t("figures.sources.description")}
        actions={
          <Link
            to="/dashboards/operations"
            className="text-sm text-action underline underline-offset-2"
          >
            {t("figures.sources.back")}
          </Link>
        }
      />
      {query.isFetching && query.data && <Refreshing />}
      <Card title={t("figures.sources.title")}>
        {request === null ? (
          <EmptyState kind="noData" message={t("figures.sources.invalid")} />
        ) : query.isError ? (
          <ErrorState
            message={t("figures.sources.error")}
            onRetry={() => {
              void query.refetch();
            }}
          />
        ) : !query.data ? (
          <TableSkeleton />
        ) : query.data.rows.length === 0 ? (
          <EmptyState kind="noData" message={t("figures.sources.empty")} />
        ) : (
          <>
            <p className="mb-3 text-sm text-ink-2">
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
        )}
      </Card>
    </PageFrame>
  );
}
