import { useTranslation } from "react-i18next";
import type { OrganizationFormController } from "./use-organization-form";

function LanguageCheckbox({
  controller,
  language,
}: {
  controller: OrganizationFormController;
  language: string;
}) {
  const { t } = useTranslation();
  const { settings, change } = controller;
  return (
    <label className="inline-flex items-center gap-2 text-label text-ink">
      <input
        type="checkbox"
        checked={settings.languages.includes(language)}
        onChange={(event) => {
          change(
            "languages",
            event.target.checked
              ? [...settings.languages, language]
              : settings.languages.filter((item) => item !== language),
          );
        }}
      />
      {t(language === "en" ? "orgAdmin.organization.english" : "orgAdmin.organization.spanish")}
    </label>
  );
}

export function OrganizationLanguages({ controller }: { controller: OrganizationFormController }) {
  const { t } = useTranslation();
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-1.5 p-0 text-xs font-bold text-ink">
        {t("orgAdmin.organization.languages")}
      </legend>
      {/* Both languages share one row: two checkboxes never take a row each. */}
      <div className="flex min-h-10 flex-wrap items-center gap-x-6 gap-y-2">
        {["es-MX", "en"].map((language) => (
          <LanguageCheckbox key={language} controller={controller} language={language} />
        ))}
      </div>
    </fieldset>
  );
}
