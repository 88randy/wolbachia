import { useQuery } from "@tanstack/react-query";
import { Download, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { Button } from "../../ui/Button";
import { buttonVariants } from "../../ui/button-variants";
import { InlineNotice } from "../../ui/InlineNotice";
import { useRegScope } from "../use-reg-list";
import { exportJobOptions } from "./export-job-query";
import type { ExportJob } from "./export-job-query";

function failureKey(job: ExportJob) {
  if (job.status === "expired") return "regulatory.exports.jobExpired";
  if (job.error_code === "export_timed_out") return "regulatory.exports.jobTimedOut";
  return "regulatory.exports.jobFailed";
}

function JobFailure({ job, onRetry }: { job: ExportJob; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <InlineNotice tone={job.status === "failed" ? "critical" : "warning"}>
      <StatusBadge domain="exportJob" state={job.status} /> {t(failureKey(job))}{" "}
      <Button
        variant="secondary"
        size="sm"
        leadingIcon={<RotateCcw aria-hidden="true" />}
        onClick={onRetry}
      >
        {t("regulatory.exports.jobRetry")}
      </Button>
    </InlineNotice>
  );
}

function JobProgress({ job }: { job: ExportJob }) {
  const { t } = useTranslation();
  return (
    <div role="status" className="flex flex-wrap items-center gap-2">
      <StatusBadge domain="exportJob" state={job.status} />
      {job.status === "ready" ? (
        <a
          href={`/api/v1/export-jobs/${job.id}/download/`}
          download
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          <Download aria-hidden="true" />
          {t("regulatory.exports.jobDownload")}
        </a>
      ) : (
        <span>{t("regulatory.exports.jobPreparing")}</span>
      )}
    </div>
  );
}

/**
 * W57, an export above one response: the file is prepared in the background. Shows its status,
 * the download once it is ready (the session cookie lets the browser stream it) and, when it
 * failed or expired, the reason with a retry. Polling lives in the query, so it ends on unmount.
 */
export function ExportJobPanel({ jobId, onRetry }: { jobId: string; onRetry: () => void }) {
  const { t } = useTranslation();
  const job = useQuery(exportJobOptions(useRegScope(), jobId));
  if (job.data === undefined) {
    return job.isError ? (
      <InlineNotice tone="critical">{t("regulatory.exports.jobUnavailable")}</InlineNotice>
    ) : (
      <p role="status">{t("regulatory.exports.pending")}</p>
    );
  }
  const finished = job.data.status === "failed" || job.data.status === "expired";
  return finished ? (
    <JobFailure job={job.data} onRetry={onRetry} />
  ) : (
    <JobProgress job={job.data} />
  );
}
