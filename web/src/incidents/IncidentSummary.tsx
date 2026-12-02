import { useTranslation } from "react-i18next";
import { Card } from "../ui/Card";
import type { Incident } from "./incidents-query";
import { IncidentDeadline } from "./IncidentDeadline";
import { IncidentLinkedRecord } from "./IncidentLinkedRecord";
import { StatusBadge } from "@/components/kit/StatusBadge";
import { incidentState } from "./incident-state";
import { incidentOriginKey } from "./incident-labels";
import { IncidentBlockers } from "./IncidentBlockers";
import styles from "./incidents.module.css";

export function IncidentSummary({ incident }: { incident: Incident }) {
  const { t } = useTranslation();
  return (
    <>
      <div className={styles.counts}>
        <StatusBadge domain="incident" state={incidentState(incident)} />
        <StatusBadge domain="incidentSeverity" state={incident.severity} />
        <span>
          {incident.owner_display ?? t("incidents.workspace.unavailable")} ·{" "}
          {t(incidentOriginKey(incident.origin))}
        </span>
      </div>
      <div className={styles.summary}>
        <Card title={t("incidents.workspace.deadline")}>
          <IncidentDeadline deadline={incident.deadline} />
        </Card>
        <Card title={t("incidents.workspace.linked")}>
          <IncidentLinkedRecord record={incident.linked_record} />
        </Card>
        <IncidentBlockers blockers={incident.blockers} />
      </div>
      <Card title={t("incidents.workspace.report")}>
        <p>{incident.description}</p>
      </Card>
    </>
  );
}
