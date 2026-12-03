import { useTranslation } from "react-i18next";
import type { Fact } from "../components/kit/FactList";
import { useFormatDate } from "../format/use-formatters";
import type { PlatformOrganizationDetail } from "./platform-queries";
import { zoneLabel } from "./wizard/timezones";

/** Country, time zone, epi week, languages and creation date of an organization. */
export function useOrganizationFacts(organization: PlatformOrganizationDetail): Fact[] {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const epiWeek =
    organization.epi_week === "mmwr" ? "platform.field.epiWeekMmwr" : "platform.field.epiWeekIso";
  const languages = organization.languages
    .map((language) => t(`platform.language.${language as "en"}`, { defaultValue: language }))
    .join(", ");
  const country = t(`platform.country.${organization.country as "MX"}`, {
    defaultValue: organization.country,
  });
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
