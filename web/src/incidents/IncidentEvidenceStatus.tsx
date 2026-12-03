import { useTranslation } from "react-i18next";
import type { useIncidentUpload } from "./use-incident-upload";

/** Verified or pending, beside the upload button (the chosen name is already on the picker). */
export function IncidentEvidenceStatus({
  upload,
}: {
  upload: ReturnType<typeof useIncidentUpload>;
}) {
  const { t } = useTranslation();
  return (
    <>
      {upload.proof && !upload.isInvalid && (
        <span className="text-label text-ink-2">
          {t(
            upload.proof.verifiedAt ? "incidents.evidence.verified" : "incidents.evidence.pending",
          )}
        </span>
      )}
      {upload.isInvalid && (
        <p role="alert" className="m-0 text-label text-critical-fg">
          {t("incidents.evidence.invalid")}
        </p>
      )}
      {upload.hasFailed && (
        <p role="alert" className="m-0 text-label text-critical-fg">
          {t("incidents.evidence.failed")}
        </p>
      )}
    </>
  );
}
