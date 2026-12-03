import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import type { Incident, IncidentScope } from "./incidents-query";
import type { useIncidentCommands } from "./use-incident-commands";
import { IncidentActions } from "./IncidentActions";
import { IncidentCommandNotice } from "./IncidentCommandNotice";
import { IncidentEvidenceList } from "./IncidentEvidenceList";

interface WorkspaceProps {
  scope: IncidentScope;
  incident: Incident;
  commands: ReturnType<typeof useIncidentCommands>;
  isFetching: boolean;
  review: () => Promise<void>;
}
function isWorkspaceBlocked({ scope, incident, commands, isFetching }: WorkspaceProps) {
  return (
    commands.isBusy ||
    Boolean(commands.failure) ||
    isFetching ||
    !scope.identity.isSettled ||
    incident.action_prerequisites?.is_open !== true
  );
}

/** Main column of W7: the report, a failed command, evidence and the actions to attend it. */
export function IncidentWorkspace(props: WorkspaceProps) {
  const { t } = useTranslation();
  const { incident, commands, review, scope } = props;
  return (
    <>
      <Section title={t("incidents.workspace.report")}>
        <p className="m-0 text-sm whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">
          {incident.description}
        </p>
      </Section>
      <IncidentCommandNotice
        failure={commands.failure}
        onReview={() => {
          void review();
        }}
      />
      <IncidentEvidenceList scope={scope} incident={incident} />
      <IncidentActions
        scope={scope}
        incident={incident}
        isBlocked={isWorkspaceBlocked(props)}
        isBusy={commands.isBusy}
        submit={commands.submit}
      />
    </>
  );
}
