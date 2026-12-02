import { Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { Button } from "../../ui/Button";
import type { PcrDetail } from "./pcr-api";
import { PcrReportUpload } from "./PcrReportUpload";
import { usePcrDownload } from "./use-pcr-command";

const UPLOADABLE = new Set(["received_by_lab", "results_received", "closed"]);

function ReportRow({ batch, index }: { batch: PcrDetail; index: number }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const download = usePcrDownload();
  const report = batch.reports[index];
  if (!report) return null;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 text-label">
      <span>
        {report.author_name} · {format(report.created_at)}
      </span>
      <Button
        variant="secondary"
        size="sm"
        leadingIcon={<Download aria-hidden="true" />}
        onClick={() => {
          void download(
            { kind: "report", id: batch.id, report_id: report.id },
            `${batch.code}-informe-${String(index + 1)}.pdf`,
          );
        }}
      >
        {t("pcr.detail.downloadReport")}
      </Button>
    </li>
  );
}

/** The laboratory's PDF reports (download) and, once the lab has the samples, an upload. */
export function PcrReport({ batch, canManage }: { batch: PcrDetail; canManage: boolean }) {
  const { t } = useTranslation();
  return (
    <Section
      title={t("pcr.detail.report")}
      description={batch.reports.length === 0 ? t("pcr.detail.noReport") : undefined}
    >
      <div className="flex flex-col gap-3">
        {batch.reports.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {batch.reports.map((report, index) => (
              <ReportRow key={report.id} batch={batch} index={index} />
            ))}
          </ul>
        )}
        {canManage && UPLOADABLE.has(batch.status) && <PcrReportUpload batch={batch} />}
      </div>
    </Section>
  );
}
