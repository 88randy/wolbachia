import { useQuery } from "@tanstack/react-query";
import { Download, FileText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { Section } from "../../components/kit/Section";
import { useFormatNumber } from "../../format/use-formatters";
import { buttonVariants } from "../../ui/button-variants";
import { InlineNotice } from "../../ui/InlineNotice";
import { useRegScope } from "../use-reg-list";
import { exportJobErrorKey } from "./export-job-error";
import { exportPreviewOptions } from "./export-job-query";
import type { ExportPreview } from "./export-job-query";

/** Columns are the file's own header cells; the row index keeps repeated names apart. */
function columnsOf(columns: readonly string[]): CardTableColumn<readonly string[]>[] {
  return columns.map((header, index) => ({
    id: String(index),
    header,
    fit: "nowrap",
    cell: (row) => row[index] ?? "",
  }));
}

function PreviewTable({ preview }: { preview: ExportPreview }) {
  const { t } = useTranslation();
  const formatNumber = useFormatNumber();
  if (preview.rows.length === 0)
    return <InlineNotice>{t("regulatory.exportJob.previewEmpty")}</InlineNotice>;
  return (
    <div className="flex flex-col gap-3">
      {preview.truncated && (
        <InlineNotice tone="warning" role="status">
          {t("regulatory.exportJob.previewTruncated")}
          {preview.row_count !== null &&
            ` ${t("regulatory.exportJob.rows")}: ${formatNumber(preview.row_count)}`}
        </InlineNotice>
      )}
      <CardTable
        label={t("regulatory.exportJob.previewTitle")}
        columns={columnsOf(preview.columns)}
        rows={preview.rows}
        rowKey={(row) => row.join("\u0000")}
      />
    </div>
  );
}

function PreviewLinks({ jobId }: { jobId: string }) {
  const { t } = useTranslation();
  const base = `/api/v1/export-jobs/${jobId}`;
  const style = buttonVariants({ variant: "secondary", size: "sm" });
  return (
    <>
      <a href={`${base}/preview-pdf/`} target="_blank" rel="noreferrer" className={style}>
        <FileText aria-hidden="true" />
        {t("regulatory.exportJob.previewPdf")}
      </a>
      <a href={`${base}/preview-pdf/`} download className={style}>
        <Download aria-hidden="true" />
        {t("regulatory.exportJob.previewPdfDownload")}
      </a>
      <a href={`${base}/download/`} download className={style}>
        <Download aria-hidden="true" />
        {t("regulatory.exportJob.previewDownload")}
      </a>
    </>
  );
}

/** First rows of the ready file, whether they are all of it (`truncated`), and the PDF preview. */
export function ExportPreviewSection({ jobId }: { jobId: string }) {
  const { t } = useTranslation();
  const preview = useQuery(exportPreviewOptions(useRegScope(), jobId));
  return (
    <Section title={t("regulatory.exportJob.previewTitle")}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <PreviewLinks jobId={jobId} />
        </div>
        {preview.isError && (
          <InlineNotice tone="critical">{t(exportJobErrorKey(preview.error))}</InlineNotice>
        )}
        {preview.data && <PreviewTable preview={preview.data} />}
      </div>
    </Section>
  );
}
