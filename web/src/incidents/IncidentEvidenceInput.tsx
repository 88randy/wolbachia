import { useTranslation } from "react-i18next";
import { FileField } from "../forms/FileField";
import type { useIncidentUpload } from "./use-incident-upload";

/** The photo picker: the button text comes from the catalog, never the browser's language. */
export function IncidentEvidenceInput({
  upload,
}: {
  upload: ReturnType<typeof useIncidentUpload>;
}) {
  const { t } = useTranslation();
  return (
    <FileField
      id="incident-evidence"
      label={t("incidents.evidence.file")}
      accept="image/jpeg,image/png"
      file={upload.proof?.file}
      hint={t("incidents.evidence.hint")}
      onChange={(event) => {
        upload.select(event.target.files?.[0]);
      }}
    />
  );
}
