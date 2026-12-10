import { useTranslation } from "react-i18next";
import type { Fact } from "../components/kit/FactList";
import { countryName, languageName } from "../format/display-names";
import { useFormatDate } from "../format/use-formatters";
import type { PlatformOrganizationDetail } from "./platform-queries";
import { zoneLabel } from "./wizard/timezones";

/** Country, time zone, epi week, languages and creation date of an organization. */
export function useOrganizationFacts(organization: PlatformOrganizationDetail): Fact[] {
  const { t, i18n } = useTranslation();
  const formatDate = useFormatDate();
  const epiWeek =
    organization.epi_week === "mmwr" ? "platform.field.epiWeekMmwr" : "platform.field.epiWeekIso";
  const languages = organization.languages
    .map((language) => languageName(language, i18n.language))
    .join(", ");
  const country = countryName(organization.country, i18n.language);
  return [
    { id: "name", label: t("platform.col.name"), value: organization.name },
    { id: "country", label: t("platform.detail.country"), value: country },
    {
      id: "timezone",
      label: t("platform.detail.timezone"),
      value: zoneLabel(organization.timezone),
    },
    { id: "epiWeek", label: t("platform.detail.epiWeek"), value: t(epiWeek) },
    { id: "languages", label: t("platform.detail.languages"), value: languages },
    {
      id: "created",
      label: t("platform.detail.created"),
      value: formatDate(organization.created_at),
    },
  ];
}
