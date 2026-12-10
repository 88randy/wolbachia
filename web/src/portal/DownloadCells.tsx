import type { Schemas } from "@wolbachia/api-client";
import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PortalDownloadLink } from "./PortalDownloadLink";
import { REPORT_LABEL } from "./portal-labels";

type Row = Schemas["PortalDownloadItem"];

/** The report name, with a lock and words when it needs a sign in. */
export function ReportCell({ row }: { row: Row }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      {t(REPORT_LABEL[row.report])}
      {row.audience === "signed_in" && (
        <span className="inline-flex items-center gap-1 text-caption font-normal text-ink-2">
          <Lock aria-hidden="true" className="size-3.5" />
          {t("portal.downloads.signedInOnly")}
        </span>
      )}
    </span>
  );
}

/** One download link per format of the report. */
export function FormatsCell({ slug, row }: { slug: string; row: Row }) {
  return (
    <span className="flex flex-wrap gap-2">
      {row.formats.map((item) => (
        <PortalDownloadLink key={item} slug={slug} report={row.report} format={item} />
      ))}
    </span>
  );
}
