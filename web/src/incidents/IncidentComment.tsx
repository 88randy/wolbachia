import { useTranslation } from "react-i18next";
import { Cluster } from "../components/kit/Cluster";
import { Button } from "../ui/Button";
import type { Incident } from "./incidents-query";
import type { IncidentCommand } from "./incident-command";
import { IncidentDraftField } from "./IncidentDraftField";
import { useIncidentComment } from "./use-incident-comment";
export interface IncidentActionProps {
  incident: Incident;
  isBlocked: boolean;
  isBusy: boolean;
  submit: (command: IncidentCommand) => Promise<boolean>;
}
export function IncidentComment(props: IncidentActionProps) {
  const { t } = useTranslation();
  const form = useIncidentComment(props);
  if (!props.incident.action_permissions.comment) return null;
  return (
    <form onSubmit={form.onSubmit}>
      <Cluster align="end">
        <div className="min-w-56 flex-1">
          <IncidentDraftField {...form.field} />
        </div>
        <Button type="submit" aria-disabled={form.isBlocked} loading={props.isBusy}>
          {t("incidents.workspace.sendComment")}
        </Button>
      </Cluster>
    </form>
  );
}
