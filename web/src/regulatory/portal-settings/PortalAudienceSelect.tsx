import { useTranslation } from "react-i18next";
import { Select } from "../../forms/Select";
import { PORTAL_AUDIENCES } from "./portal-config";
import type { Audience, Report } from "./portal-config";

interface PortalAudienceSelectProps {
  report: Report;
  /** Already translated name of the report, for the label. */
  name: string;
  value: Audience;
  onChange: (audience: Audience) => void;
}

/** Who may download one report: anyone, or only a signed-in reader. */
export function PortalAudienceSelect({ report, name, value, onChange }: PortalAudienceSelectProps) {
  const { t } = useTranslation();
  return (
    <Select
      id={`portal-audience-${report}`}
      label={t("regulatory.portal.downloads.audience", { report: name })}
      value={value}
      options={PORTAL_AUDIENCES.map((audience) => ({
        value: audience,
        label: t(`regulatory.portal.audience.${audience}`),
      }))}
      onChange={(event) => {
        const audience = PORTAL_AUDIENCES.find((item) => item === event.target.value);
        if (audience !== undefined) onChange(audience);
      }}
    />
  );
}
