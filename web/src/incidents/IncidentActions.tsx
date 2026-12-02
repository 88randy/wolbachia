import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import { IncidentComment } from "./IncidentComment";
import { IncidentReassign } from "./IncidentReassign";
import { IncidentSeverity } from "./IncidentSeverity";
import { IncidentVoid } from "./IncidentVoid";
import { IncidentClose } from "./IncidentClose";
import type { IncidentActionProps } from "./IncidentComment";
import type { IncidentScope } from "./incidents-query";
import styles from "./incidents.module.css";

/** The actions the user may take (hidden without permission); blocked by state, they say why. */
export function IncidentActions(props: IncidentActionProps & { scope: IncidentScope }) {
  const { t } = useTranslation();
  const permissions = props.incident.action_permissions;
  return (
    <>
      <Section
        title={t("incidents.workspace.actions")}
        description={props.isBlocked ? t("incidents.workspace.actionsBlocked") : undefined}
      >
        <div className={styles.actions}>
          <IncidentComment {...props} />
          {permissions.reassign && <IncidentReassign {...props} />}
          {permissions.change_severity && <IncidentSeverity {...props} />}
          {permissions.void && <IncidentVoid {...props} />}
        </div>
      </Section>
      {permissions.close && <IncidentClose {...props} />}
    </>
  );
}
