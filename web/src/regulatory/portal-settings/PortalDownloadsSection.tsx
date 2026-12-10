import { useTranslation } from "react-i18next";
import { FormSection } from "../../components/kit/FormSection";
import { PortalDownloadRow } from "./PortalDownloadRow";
import { PORTAL_REPORTS } from "./portal-config";
import { useProblemText } from "./use-problem-text";
import type { PortalForm } from "./use-portal-form";

/** The W71 catalog: only reports whose indicator is on can be offered. */
export function PortalDownloadsSection({ form }: { form: PortalForm }) {
  const { t } = useTranslation();
  const say = useProblemText();
  const available = PORTAL_REPORTS.filter((report) => form.draft.indicators.includes(report));
  const error = say(form.problems.downloads);
  return (
    <FormSection
      title={t("regulatory.portal.downloads.title")}
      description={t("regulatory.portal.downloads.description")}
    >
      <div className="flex max-w-2xl flex-col gap-3">
        {available.length === 0 && (
          <p className="m-0 text-label text-ink-2">{t("regulatory.portal.downloads.empty")}</p>
        )}
        {available.map((report) => (
          <PortalDownloadRow key={report} report={report} form={form} />
        ))}
        {error !== undefined && (
          <p role="alert" className="m-0 text-xs font-semibold text-critical-fg">
            {error}
          </p>
        )}
      </div>
    </FormSection>
  );
}
