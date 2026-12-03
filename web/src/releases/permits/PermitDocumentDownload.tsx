import { Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import { usePermitDownload } from "./use-permit-download";

interface Props {
  permitId: string;
  revision: number;
  fileName: string;
}

/** Authorized download of the version's official document: a compact fact value ("Revisión 1"). */
export function PermitDocumentDownload({ permitId, revision, fileName }: Props) {
  const { t } = useTranslation();
  const { download, failed } = usePermitDownload(permitId, revision, fileName);
  const label = t("permits.detail.revision", { revision });
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        leadingIcon={<Download aria-hidden="true" />}
        aria-label={`${t("permits.document.download")} · ${label}`}
        onClick={download}
      >
        {label}
      </Button>
      {failed && (
        <p role="alert" className="m-0 text-label text-critical-fg">
          {t("permits.document.failed")}
        </p>
      )}
    </>
  );
}
