import { useTranslation } from "react-i18next";
import { Cluster } from "../components/kit/Cluster";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import type { IncidentScope } from "./incidents-query";
import type { IncidentActionProps } from "./IncidentComment";
import { useIncidentReassign } from "./use-incident-reassign";
import { IncidentOwnerSearch } from "./IncidentOwnerSearch";
import { IncidentOwnerSelect } from "./IncidentOwnerSelect";
import { IncidentOwnerPaging } from "./IncidentOwnerPaging";

/** Search, pick and page the owners on one control line; "Reasignar" last. */
export function IncidentReassign(props: IncidentActionProps & { scope: IncidentScope }) {
  const { t } = useTranslation();
  const controller = useIncidentReassign(props);
  return (
    <fieldset disabled={props.isBusy} className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <Cluster align="end">
        <div className="min-w-48 flex-1">
          <IncidentOwnerSearch controller={controller} />
        </div>
        <div className="min-w-48 flex-1">
          <IncidentOwnerSelect controller={controller} />
        </div>
        <IncidentOwnerPaging controller={controller} />
        <Button aria-disabled={controller.isBlocked} onClick={controller.reassign}>
          {t("incidents.workspace.reassign")}
        </Button>
      </Cluster>
      {controller.query.isError && <ErrorState onRetry={controller.retry} />}
    </fieldset>
  );
}
