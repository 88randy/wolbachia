import { useTranslation } from "react-i18next";
import { REPORT_LABEL } from "../../portal/portal-labels";
import { Switch } from "../../ui/Switch";
import { PortalAudienceSelect } from "./PortalAudienceSelect";
import { PortalFormatChoices } from "./PortalFormatChoices";
import type { Report } from "./portal-config";
import type { PortalForm } from "./use-portal-form";

interface RowProps {
  report: Report;
  form: PortalForm;
}

/** Formats and audience of an offered report. */
function DownloadChoice({ report, form, name }: RowProps & { name: string }) {
  const choice = form.draft.downloads[report];
  if (choice === undefined) return null;
  return (
    <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
      <PortalFormatChoices
        name={name}
        choice={choice}
        onChange={(formats) => {
          form.setDownload(report, { formats });
        }}
      />
      <PortalAudienceSelect
        report={report}
        name={name}
        value={choice.audience}
        onChange={(audience) => {
          form.setDownload(report, { audience });
        }}
      />
    </div>
  );
}

/** One report: offered or not, its formats and who may download it. */
export function PortalDownloadRow({ report, form }: RowProps) {
  const { t } = useTranslation();
  const name = t(REPORT_LABEL[report]);
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line px-4 py-3">
      <Switch
        label={t("regulatory.portal.downloadsOffer", { report: name })}
        isOn={form.draft.downloads[report] !== undefined}
        onChange={(isOn) => {
          form.setDownload(report, isOn ? {} : null);
        }}
      />
      <DownloadChoice report={report} form={form} name={name} />
    </div>
  );
}
