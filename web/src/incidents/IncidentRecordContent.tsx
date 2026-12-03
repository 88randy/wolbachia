import { useTranslation } from "react-i18next";
import { RecordPage } from "../components/kit/RecordPage";
import { StatusBadge } from "../components/kit/StatusBadge";
import { DetailCenter } from "../components/templates/DetailCenter";
import { Refreshing } from "../ui/Refreshing";
import { ErrorState } from "../ui/ErrorState";
import { incidentOriginKey } from "./incident-labels";
import { incidentState } from "./incident-state";
import { IncidentBlockers } from "./IncidentBlockers";
import { IncidentSummary } from "./IncidentSummary";
import { IncidentThread } from "./IncidentThread";
import { IncidentWorkspace } from "./IncidentWorkspace";
import type { Incident } from "./incidents-query";
import type { useIncidentRecord } from "./use-incident-record";

interface ContentProps {
  code: string;
  incident: Incident;
  record: ReturnType<typeof useIncidentRecord>;
}

function IncidentStatus({ incident }: { incident: Incident }) {
  return (
    <>
      <StatusBadge domain="incident" state={incidentState(incident)} />
      <StatusBadge domain="incidentSeverity" state={incident.severity} />
    </>
  );
}

/** Type and origin, plus the center when the user sees several. */
function IncidentSubtitle({ incident }: { incident: Incident }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      {incident.type_snapshot?.label ?? t("incidents.workspace.unavailable")} ·{" "}
      {t(incidentOriginKey(incident.origin))}
      <DetailCenter centerId={incident.center} />
    </span>
  );
}

/** W7 on the record template: report, evidence and actions; facts and blockers on the rail. */
export function IncidentRecordContent({ code, incident, record }: ContentProps) {
  const { t } = useTranslation();
  return (
    <RecordPage
      code={code}
      kind={t("discovery.typeOne.incident")}
      status={<IncidentStatus incident={incident} />}
      subtitle={<IncidentSubtitle incident={incident} />}
      notices={
        <>
          {record.query.isFetching && <Refreshing />}
          {record.query.isError && <ErrorState error={record.query.error} onRetry={record.retry} />}
        </>
      }
      rail={
        <>
          <IncidentSummary incident={incident} />
          <IncidentBlockers blockers={incident.blockers} />
        </>
      }
      history={<IncidentThread events={incident.timeline} />}
    >
      <IncidentWorkspace {...record.workspace} incident={incident} />
    </RecordPage>
  );
}
