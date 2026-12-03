import { useTranslation } from "react-i18next";
import { Cluster } from "../components/kit/Cluster";
import type { IncidentActionProps } from "./IncidentComment";
import { IncidentDraftField } from "./IncidentDraftField";
import { IncidentActionConfirmation } from "./IncidentActionConfirmation";
import { useIncidentVoid } from "./use-incident-void";
export function IncidentVoid(props: IncidentActionProps) {
  const { t } = useTranslation();
  const form = useIncidentVoid(props);
  return (
    <section className="flex min-w-0 flex-col gap-1">
      <Cluster align="end">
        <div className="min-w-56 flex-1">
          <IncidentDraftField {...form.field} />
        </div>
        <IncidentActionConfirmation action="void" {...form.confirmation} />
      </Cluster>
      {form.isDependent && (
        <p className="m-0 text-label text-ink-2">{t("incidents.workspace.voidBlocked")}</p>
      )}
    </section>
  );
}
