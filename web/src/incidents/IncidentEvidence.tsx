import { useTranslation } from "react-i18next";
import { Cluster } from "../components/kit/Cluster";
import type { Incident, IncidentScope } from "./incidents-query";
import { useIncidentUpload } from "./use-incident-upload";
import { IncidentEvidenceInput } from "./IncidentEvidenceInput";
import { IncidentEvidenceStatus } from "./IncidentEvidenceStatus";
import { IncidentEvidenceUpload } from "./IncidentEvidenceUpload";
interface EvidenceProps {
  scope: IncidentScope;
  incident: Incident;
  isBlocked: boolean;
  onVerified: (id: string) => void;
}
export function IncidentEvidence({ scope, incident, isBlocked, onVerified }: EvidenceProps) {
  const { t } = useTranslation();
  const upload = useIncidentUpload(scope, { id: incident.id, onVerified });
  if (!incident.action_prerequisites?.can_upload_evidence)
    return <p className="m-0 text-label text-ink-2">{t("incidents.evidence.noPermission")}</p>;
  return (
    <fieldset
      disabled={isBlocked || upload.isBusy}
      className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
    >
      <IncidentEvidenceInput upload={upload} />
      <Cluster>
        <IncidentEvidenceUpload upload={upload} isBlocked={isBlocked} />
        <IncidentEvidenceStatus upload={upload} />
      </Cluster>
    </fieldset>
  );
}
