import { useQuery } from "@tanstack/react-query";
import type { Schemas } from "@wolbachia/api-client";
import { unwrap } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { Section } from "../../components/kit/Section";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useFormatNumber } from "../../format/use-formatters";
import { orgScopedQueryOptions } from "../../session/org-scoped-query";
import { useDocumentTitle } from "../../shell/use-document-title";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { EmptyValue } from "../../ui/EmptyValue";
import { ErrorState } from "../../ui/ErrorState";
import { useRegScope } from "../use-reg-list";

type Row = Schemas["RetentionRow"];

function useRetention() {
  const { client, identity } = useRegScope();
  return useQuery({
    ...orgScopedQueryOptions(identity, {
      key: ["regulatory", "retention"],
      queryFn: async ({ signal }) => unwrap(await client.GET("/api/v1/retention/", { signal })),
    }),
    enabled: identity.isSettled,
  });
}

function useRunColumns(): CardTableColumn<Row>[] {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  const formatNumber = useFormatNumber();
  return [
    {
      id: "lastRun",
      header: t("regulatory.retention.col.lastRun"),
      fit: "nowrap",
      cell: (row) =>
        row.last_run_at ? formatDateTime(row.last_run_at) : t("regulatory.retention.notRecorded"),
    },
    {
      id: "processed",
      header: t("regulatory.retention.col.processed"),
      align: "end",
      cell: (row) =>
        row.records_processed === null ? <EmptyValue /> : formatNumber(row.records_processed),
    },
  ];
}

function useRetentionColumns(): CardTableColumn<Row>[] {
  const { t } = useTranslation();
  return [
    {
      id: "type",
      header: t("regulatory.retention.col.type"),
      cell: (row) => t(`regulatory.retention.type.${row.code as "auth_token_pairs"}`),
    },
    {
      id: "period",
      header: t("regulatory.retention.col.period"),
      align: "end",
      cell: (row) => t("regulatory.retention.period", { count: row.period_days }),
    },
    {
      id: "action",
      header: t("regulatory.retention.col.action"),
      cell: (row) => <StatusBadge domain="retentionAction" state={row.action} />,
    },
    ...useRunColumns(),
  ];
}

function RetentionTable({ rows }: { rows: readonly Row[] }) {
  const { t } = useTranslation();
  return (
    <Section
      title={t("regulatory.retention.title")}
      description={t("regulatory.retention.note")}
      inset="flush"
    >
      <CardTable
        label={t("regulatory.retention.title")}
        columns={useRetentionColumns()}
        rows={rows}
        rowKey={(row) => row.code}
      />
    </Section>
  );
}

/**
 * W61: the retention jobs that exist today, read only (there is no policy editor yet). Processed
 * counts are totals of the last run: the deleted rows have no list behind them.
 */
export function RetentionPage() {
  const { t } = useTranslation();
  useDocumentTitle(t("regulatory.retention.title"));
  const query = useRetention();
  const data = query.data;
  return (
    <PageShell>
      <PageHeader
        title={t("regulatory.retention.title")}
        description={
          data
            ? t("regulatory.retention.nightly", { time: data.nightly_at, zone: data.timezone })
            : t("regulatory.retention.description")
        }
      />
      {query.isError && (
        <ErrorState
          message={t("regulatory.retention.error")}
          onRetry={() => void query.refetch()}
        />
      )}
      {data === undefined && !query.isError && <CardSkeleton announce={false} />}
      {data && <RetentionTable rows={data.rows} />}
    </PageShell>
  );
}
