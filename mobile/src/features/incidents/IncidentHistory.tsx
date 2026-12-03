import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { SectionTitle } from "../../ui/SectionTitle.tsx";
import { IncidentHistoryRow } from "./IncidentHistoryRow.tsx";
import type { IncidentState } from "./types.ts";
import type { M12Model } from "./use-m-12.ts";

function typeLabel(state: IncidentState | null, typeId: string, code: string): string {
  return state?.types.find((type) => type.current_version_id === typeId)?.label ?? code;
}

/** The complete own feed from the last refresh; receipts come only from delivery records. */
export function IncidentHistory({ model }: { readonly model: M12Model }) {
  const t = useT();
  const incidents = model.state?.incidents ?? [];
  if (incidents.length === 0) {
    if (!model.state?.canRead) return null;
    return <AppText tone="secondary">{t("mobile.incidents.noIncidents")}</AppText>;
  }
  const markRead = (id: string, revision: number) => {
    void model.service.markRead(id, revision).then(model.refresh, () => undefined);
  };
  return (
    <>
      <SectionTitle title={t("mobile.incidents.mine")} />
      {incidents.map((incident) => (
        <IncidentHistoryRow
          key={incident.id}
          incident={incident}
          label={typeLabel(model.state, incident.type_id, incident.code)}
          replies={(model.state?.replies ?? []).filter((row) => row.incidentId === incident.id)}
          markRead={markRead}
          refresh={() => void model.refresh()}
        />
      ))}
    </>
  );
}
