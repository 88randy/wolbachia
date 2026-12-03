import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import { Stack } from "../components/kit/Stack";
import { InlineNotice } from "../ui/InlineNotice";
import { IncidentComment } from "./IncidentComment";
import { IncidentReassign } from "./IncidentReassign";
import { IncidentSeverity } from "./IncidentSeverity";
import { IncidentVoid } from "./IncidentVoid";
import { IncidentClose } from "./IncidentClose";
import type { IncidentActionProps } from "./IncidentComment";
import type { IncidentScope } from "./incidents-query";

/**
 * The actions the user may take (hidden without permission); blocked by state, they say why.
 * A closed or voided incident takes no more actions: one line says so instead of idle forms.
 */
export function IncidentActions(props: IncidentActionProps & { scope: IncidentScope }) {
  const { t } = useTranslation();
  const permissions = props.incident.action_permissions;
  if (props.incident.action_prerequisites?.is_open === false)
    return <InlineNotice tone="info">{t("incidents.workspace.notOpen")}</InlineNotice>;
  return (
    <>
      <Section
        title={t("incidents.workspace.actions")}
        description={props.isBlocked ? t("incidents.workspace.actionsBlocked") : undefined}
      >
        <Stack gap="lg">
          <IncidentComment {...props} />
          {permissions.reassign && <IncidentReassign {...props} />}
          {permissions.change_severity && <IncidentSeverity {...props} />}
          {permissions.void && <IncidentVoid {...props} />}
        </Stack>
      </Section>
      {permissions.close && <IncidentClose {...props} />}
    </>
  );
}
