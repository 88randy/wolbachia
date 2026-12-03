import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { formatInboxTime } from "../../sync/format-time.ts";
import { useOrganizationTimeZone } from "../../sync/use-organization-time-zone.ts";
import { CommunityChoiceList } from "./CommunityChoiceList.tsx";
import type { CommunityModel } from "./use-community.ts";

const NO_LINK = "none";

/** One row per incident this courier reported on the phone, plus "none". */
export function CommunityIncidentChoices({ model }: { readonly model: CommunityModel }) {
  const t = useT();
  const locale = useLocale();
  const timeZone = useOrganizationTimeZone();
  const options = [
    { id: NO_LINK, label: t("mobile.community.noIncident") },
    ...model.incidents.map((incident) => ({
      id: incident.id,
      label: formatInboxTime(incident.deviceTime, { locale, timeZone }),
      hint: t("mobile.community.incidentHint"),
    })),
  ];
  return (
    <CommunityChoiceList
      options={options}
      selectedId={model.draft.incidentId ?? NO_LINK}
      onSelect={(id) => {
        model.edit({ incidentId: id === NO_LINK ? null : id });
      }}
      emptyLabel=""
      disabled={model.isSaving}
    />
  );
}
