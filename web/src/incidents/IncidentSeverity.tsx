import { useTranslation } from "react-i18next";
import { Cluster } from "../components/kit/Cluster";
import { Select } from "../forms/Select";
import { Button } from "../ui/Button";
import type { IncidentActionProps } from "./IncidentComment";
import { useIncidentSeverity } from "./use-incident-severity";
export function IncidentSeverity(props: IncidentActionProps) {
  const { t } = useTranslation();
  const form = useIncidentSeverity(props);
  return (
    <fieldset disabled={props.isBusy} className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
      <Cluster align="end">
        <div className="min-w-48 flex-1">
          <Select {...form.field} />
        </div>
        <Button variant="secondary" aria-disabled={form.isBlocked} onClick={form.submit}>
          {t("incidents.workspace.changeSeverity")}
        </Button>
      </Cluster>
      {form.isProtected && (
        <p className="m-0 text-label text-ink-2">{t("incidents.workspace.protected")}</p>
      )}
    </fieldset>
  );
}
