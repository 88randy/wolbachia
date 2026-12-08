import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { Section } from "../../components/kit/Section";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useFormatNumber } from "../../format/use-formatters";
import { EmptyValue } from "../../ui/EmptyValue";
import { InlineNotice } from "../../ui/InlineNotice";
import { useRegScope } from "../use-reg-list";
import { exportRevisionsOptions } from "./export-job-query";
import type { ExportRevision } from "./export-job-query";

const BYTES_PER_KIB = 1024;

function Version({ entry, currentId }: { entry: ExportRevision; currentId: string }) {
  const { t } = useTranslation();
  const label =
    entry.revision === 1 ? t("regulatory.exportJob.historyOriginal") : String(entry.revision);
  if (entry.job.id === currentId)
    return (
      <span className="font-semibold" aria-current="page">
        {label}
        <span className="sr-only"> {t("regulatory.exportJob.historyCurrent")}</span>
      </span>
    );
  return (
    <Link
      to="/regulatory/exports/$jobId"
      params={{ jobId: entry.job.id }}
      className="font-semibold text-action hover:underline"
    >
      {label}
    </Link>
  );
}

function useFileColumns(): CardTableColumn<ExportRevision>[] {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  const formatNumber = useFormatNumber();
  return [
    {
      id: "created",
      header: t("regulatory.exportJob.created"),
      fit: "nowrap",
      priority: "low",
      cell: (entry) => formatDateTime(entry.job.created_at),
    },
    {
      id: "size",
      header: t("regulatory.exportJob.historySize"),
      align: "end",
      priority: "low",
      cell: (entry) =>
        entry.size_bytes === null ? (
          <EmptyValue />
        ) : (
          `${formatNumber(Math.ceil(entry.size_bytes / BYTES_PER_KIB))} KB`
        ),
    },
  ];
}

function useHistoryColumns(currentId: string): CardTableColumn<ExportRevision>[] {
  const { t } = useTranslation();
  return [
    {
      id: "revision",
      header: t("regulatory.exportJob.historyRevision"),
      fit: "nowrap",
      cell: (entry) => <Version entry={entry} currentId={currentId} />,
    },
    {
      id: "reason",
      header: t("regulatory.exportJob.historyReason"),
      cell: (entry) => entry.reason ?? <EmptyValue />,
    },
    {
      id: "status",
      header: t("regulatory.exportJob.historyStatus"),
      cell: (entry) => <StatusBadge domain="exportJob" state={entry.job.status} />,
    },
    ...useFileColumns(),
  ];
}

/** Original and every revision of the file, oldest first; the original is never replaced. */
export function ExportRevisionHistory({ jobId }: { jobId: string }) {
  const { t } = useTranslation();
  const revisions = useQuery(exportRevisionsOptions(useRegScope(), jobId));
  const columns = useHistoryColumns(jobId);
  return (
    <Section title={t("regulatory.exportJob.historyTitle")} inset="flush">
      {revisions.isError ? (
        <InlineNotice tone="critical">{t("regulatory.exportJob.unavailable")}</InlineNotice>
      ) : (
        <CardTable
          label={t("regulatory.exportJob.historyTitle")}
          columns={columns}
          rows={revisions.data ?? []}
          rowKey={(entry) => entry.job.id}
        />
      )}
    </Section>
  );
}
