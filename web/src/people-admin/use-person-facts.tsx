import { useTranslation } from "react-i18next";
import type { Fact } from "../components/kit/FactList";
import { EmptyValue } from "../ui/EmptyValue";
import type { PeopleLookups } from "./use-people-lookups";
import type { Person } from "./users-query";

/** Center, profiles and work contact of a person (work data only, never neighbors). */
export function usePersonFacts(person: Person, lookups: PeopleLookups): Fact[] {
  const { t } = useTranslation();
  const profiles = lookups.hasProfiles
    ? [
        {
          id: "profiles",
          label: t("users.column.profiles"),
          value: lookups.profilesOf(person.membership_id) || <EmptyValue />,
        },
      ]
    : [];
  return [
    { id: "center", label: t("users.column.center"), value: lookups.centerName(person.center_id) },
    ...profiles,
    { id: "email", label: t("users.record.email"), value: person.work_email || <EmptyValue /> },
    { id: "phone", label: t("users.record.phone"), value: person.work_phone || <EmptyValue /> },
  ];
}
