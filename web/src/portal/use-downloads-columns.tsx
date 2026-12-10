import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import type { CardTableColumn } from "../components/kit/CardTable";
import { FormatsCell, ReportCell } from "./DownloadCells";
import { usePortalFormat } from "./use-portal-format";
import { usePortalPeriodText } from "./use-portal-period-text";

export type DownloadRow = Schemas["PortalDownloadItem"];

/** Report, period, cut-off and one link per format. */
export function useDownloadsColumns(slug: string): CardTableColumn<DownloadRow>[] {
  const { t } = useTranslation();
  const format = usePortalFormat();
  const periodText = usePortalPeriodText();
  return [
    {
      id: "report",
      header: t("portal.downloads.col.report"),
      cell: (row) => <ReportCell row={row} />,
    },
    {
      id: "period",
      header: t("portal.downloads.col.period"),
      cell: (row) => periodText(row.period),
    },
    {
      id: "cutoff",
      header: t("portal.downloads.col.cutoff"),
      fit: "nowrap",
      cell: (row) => (row.cutoff === null ? t("portal.noCutoff") : format.date(row.cutoff)),
    },
    {
      id: "formats",
      header: t("portal.downloads.col.formats"),
      cell: (row) => <FormatsCell slug={slug} row={row} />,
    },
  ];
}
