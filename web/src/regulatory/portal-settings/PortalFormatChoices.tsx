import { useTranslation } from "react-i18next";
import { FORMAT_CHOICE_LABEL, PORTAL_FORMATS } from "./portal-config";
import type { DownloadDraft, Format } from "./portal-config";

interface PortalFormatChoicesProps {
  /** Already translated name of the report, for the group label. */
  name: string;
  choice: DownloadDraft;
  onChange: (formats: readonly Format[]) => void;
}

/** CSV and PDF checkboxes of one report. */
export function PortalFormatChoices({ name, choice, onChange }: PortalFormatChoicesProps) {
  const { t } = useTranslation();
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-2 p-0 text-label font-semibold text-ink">
        {t("regulatory.portal.downloadsFormats", { report: name })}
      </legend>
      <div className="flex gap-4">
        {PORTAL_FORMATS.map((format) => (
          <label key={format} className="flex items-center gap-2 text-label text-ink">
            <input
              type="checkbox"
              checked={choice.formats.includes(format)}
              onChange={(event) => {
                onChange(
                  event.target.checked
                    ? [...choice.formats, format]
                    : choice.formats.filter((item) => item !== format),
                );
              }}
            />
            {t(FORMAT_CHOICE_LABEL[format])}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
