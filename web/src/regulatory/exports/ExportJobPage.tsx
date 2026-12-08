import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import type { Fact } from "../../components/kit/FactList";
import { RecordPage } from "../../components/kit/RecordPage";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useFormatCalendarRange, useFormatNumber } from "../../format/use-formatters";
import { EmptyValue } from "../../ui/EmptyValue";
import { InlineNotice } from "../../ui/InlineNotice";
import { useRegScope } from "../use-reg-list";
import { ExportPreviewSection } from "./ExportPreviewSection";
import { ExportReviseSheet } from "./ExportReviseSheet";
import { ExportRevisionHistory } from "./ExportRevisionHistory";
import { exportJobOptions } from "./export-job-query";
import type { ExportJob } from "./export-job-query";

/** Each state of a job that has no file says what happened and the next step, never a blank. */
const JOB_NOTICES: Readonly<
  Record<string, { key: MessageKey; tone: "info" | "warning" | "critical" }>
> = {
  queued: { key: "regulatory.exports.jobPreparing", tone: "info" },
  running: { key: "regulatory.exports.jobPreparing", tone: "info" },
  failed: { key: "regulatory.exportJob.errorFailed", tone: "critical" },
  expired: { key: "regulatory.exportJob.errorExpired", tone: "warning" },
};

function useJobFacts(job: ExportJob): Fact[] {
  const { t } = useTranslation();
  const formatRange = useFormatCalendarRange();
  const formatNumber = useFormatNumber();
  const formatDateTime = useFormatDateTime();
  return [
    {
      id: "period",
      label: t("regulatory.exportJob.period"),
      value: formatRange(job.date_from, job.date_to),
    },
    {
      id: "rows",
      label: t("regulatory.exportJob.rows"),
      value: job.row_count === null ? <EmptyValue /> : formatNumber(job.row_count),
    },
    {
      id: "created",
      label: t("regulatory.exportJob.created"),
      value: formatDateTime(job.created_at),
    },
    {
      id: "expires",
      label: t("regulatory.exportJob.expires"),
      value: job.expires_at === null ? <EmptyValue /> : formatDateTime(job.expires_at),
    },
  ];
}

function JobBody({ job }: { job: ExportJob }) {
  const { t } = useTranslation();
  const notice = JOB_NOTICES[job.status];
  return (
    <RecordPage
      code={job.dataset}
      kind={t("regulatory.exportJob.title")}
      status={<StatusBadge domain="exportJob" state={job.status} />}
      subtitle={t("regulatory.exportJob.description")}
      actions={
        <ExportReviseSheet
          jobId={job.id}
          isRevisable={job.status === "ready" || job.status === "expired"}
        />
      }
      notices={notice && <InlineNotice tone={notice.tone}>{t(notice.key)}</InlineNotice>}
      rail={<FactList facts={useJobFacts(job)} />}
    >
      {job.status === "ready" && <ExportPreviewSection jobId={job.id} />}
      <ExportRevisionHistory jobId={job.id} />
    </RecordPage>
  );
}

/**
 * Official file (W57 detail, the destination of the `export.ready` / `export.failed` notices): the
 * job's status, a preview of its first rows and a PDF preview, and the history of its
 * revisions. Only the requester can read it; the backend answers 404 to anyone else.
 */
export function ExportJobPage() {
  const { t } = useTranslation();
  const { jobId = "" } = useParams({ strict: false });
  const job = useQuery(exportJobOptions(useRegScope(), jobId));
  if (job.data) return <JobBody job={job.data} />;
  return job.isError ? (
    <InlineNotice tone="critical">{t("regulatory.exportJob.unavailable")}</InlineNotice>
  ) : (
    <p role="status">{t("regulatory.exports.pending")}</p>
  );
}
