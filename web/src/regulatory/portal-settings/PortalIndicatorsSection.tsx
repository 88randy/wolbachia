import { useTranslation } from "react-i18next";
import { FormSection } from "../../components/kit/FormSection";
import { Switch } from "../../ui/Switch";
import { PORTAL_INDICATORS } from "./portal-config";
import type { PortalForm } from "./use-portal-form";

function IndicatorChoices({ form }: { form: PortalForm }) {
  const { t } = useTranslation();
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-2 p-0 text-label font-semibold text-ink">
        {t("regulatory.portal.indicators")}
      </legend>
      {/* Six short choices in two columns, not one tall list. */}
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {PORTAL_INDICATORS.map((code) => (
          <label key={code} className="flex items-center gap-2.5 text-label text-ink">
            <input
              type="checkbox"
              checked={form.draft.indicators.includes(code)}
              onChange={(event) => {
                form.toggleIndicator(code, event.target.checked);
              }}
            />
            {t(`regulatory.portal.indicator.${code}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** On/off of the portal and the indicators it shows. */
export function PortalIndicatorsSection({ form }: { form: PortalForm }) {
  const { t } = useTranslation();
  return (
    <FormSection
      title={t("regulatory.portal.enabled")}
      description={t("regulatory.portal.enabledHint")}
    >
      <div className="flex flex-col gap-4">
        <Switch
          label={t("regulatory.portal.enabled")}
          isOn={form.draft.enabled}
          onChange={(enabled) => {
            form.patch({ enabled });
          }}
        />
        <IndicatorChoices form={form} />
      </div>
    </FormSection>
  );
}
