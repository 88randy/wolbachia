import { Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "../ui/button-variants";
import { FORMAT_LABEL, REPORT_LABEL } from "./portal-labels";

/**
 * One file of W71. A plain link with `download`: the browser sends the session cookie itself, and
 * the server answers 404 when the report is not configured for this visitor.
 */
export function PortalDownloadLink(props: {
  slug: string;
  report: "releases_by_week" | "coverage";
  format: "csv" | "pdf";
}) {
  const { t } = useTranslation();
  const { slug, report, format } = props;
  return (
    <a
      href={`/api/v1/portal/${encodeURIComponent(slug)}/downloads/${report}.${format}`}
      download
      aria-label={t("portal.downloads.get", {
        report: t(REPORT_LABEL[report]),
        format: t(FORMAT_LABEL[format]),
      })}
      className={buttonVariants({ variant: "secondary", size: "sm" })}
    >
      <Download aria-hidden="true" className="size-4" />
      {t(FORMAT_LABEL[format])}
    </a>
  );
}
