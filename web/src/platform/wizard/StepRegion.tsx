import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { Combobox } from "../../ui/Combobox";
import { ChoiceCards } from "../ChoiceCards";
import { PickerField } from "./PickerField";
import { useStepError } from "./step-props";
import type { StepProps } from "./step-props";
import { countryName, languageName } from "../../format/display-names";
import { LOCALES } from "../../i18n/locale";
import { COUNTRIES, defaultTimezone, zoneLabel, zonesOf } from "./timezones";
import type { Language } from "./wizard-draft";

function CountryField({ draft, onChange }: StepProps) {
  const { t, i18n } = useTranslation();
  const countries = useMemo(
    () =>
      COUNTRIES.map((code) => ({
        value: code,
        label: countryName(code, i18n.language),
        detail: code,
      })).sort((first, second) => first.label.localeCompare(second.label, i18n.language)),
    [i18n.language],
  );
  return (
    <PickerField id="platform-country" label={t("platform.field.country")}>
      <Combobox
        id="platform-country"
        value={draft.country}
        options={countries}
        placeholder={t("platform.field.country")}
        onValueChange={(country) => {
          if (country) onChange({ country, timezone: defaultTimezone(country) });
        }}
      />
    </PickerField>
  );
}

function ZoneField({ draft, errors, onChange }: StepProps) {
  const { t } = useTranslation();
  const zoneError = useStepError(errors)("timezone");
  const zones = zonesOf(draft.country).map((zone) => ({ value: zone, label: zoneLabel(zone) }));
  return (
    <PickerField id="platform-timezone" label={t("platform.field.timezone")} error={zoneError}>
      <Combobox
        id="platform-timezone"
        value={draft.timezone}
        options={zones}
        invalid={zoneError !== undefined}
        placeholder={t("platform.field.timezone")}
        onValueChange={(timezone) => {
          if (timezone) onChange({ timezone });
        }}
      />
    </PickerField>
  );
}

function LanguageChoices({ draft, errors, onChange }: StepProps) {
  const { t, i18n } = useTranslation();
  const error = useStepError(errors)("languages");
  const toggle = (language: Language, isOn: boolean) => {
    const languages = isOn
      ? [...draft.languages, language]
      : draft.languages.filter((item) => item !== language);
    onChange({ languages: LOCALES.filter((item) => languages.includes(item)) });
  };
  return (
    <fieldset className="m-0 flex flex-col items-start gap-2 border-0 p-0">
      <legend className="mb-1.5 p-0 text-label font-semibold text-ink-2">
        {t("platform.field.languages")}
      </legend>
      {LOCALES.map((language) => (
        <label key={language} className="flex items-center gap-2 text-label text-ink">
          <input
            type="checkbox"
            checked={draft.languages.includes(language)}
            onChange={(event) => {
              toggle(language, event.target.checked);
            }}
          />
          {languageName(language, i18n.language)}
        </label>
      ))}
      {error && <p className="m-0 text-caption text-critical-fg">{error}</p>}
    </fieldset>
  );
}

/** Step 2: country, time zone, epidemiological week and languages. */
export function StepRegion(props: StepProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-5">
      <FieldGrid>
        <CountryField {...props} />
        <ZoneField {...props} />
      </FieldGrid>
      <ChoiceCards
        name="epi-week"
        legend={t("platform.field.epiWeek")}
        value={props.draft.epiWeek}
        options={[
          { value: "iso", label: t("platform.field.epiWeekIso") },
          { value: "mmwr", label: t("platform.field.epiWeekMmwr") },
        ]}
        onChange={(epiWeek) => {
          props.onChange({ epiWeek });
        }}
      />
      <LanguageChoices {...props} />
    </div>
  );
}
