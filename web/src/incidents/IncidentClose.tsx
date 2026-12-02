import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import type { IncidentActionProps } from "./IncidentComment";
import type { IncidentScope } from "./incidents-query";
import { IncidentEvidence } from "./IncidentEvidence";
import { IncidentDraftField } from "./IncidentDraftField";
import { IncidentActionConfirmation } from "./IncidentActionConfirmation";
import { useIncidentClose } from "./use-incident-close";
import styles from "./incidents.module.css";

export function IncidentClose(props: IncidentActionProps & { scope: IncidentScope }) {
  const { t } = useTranslation();
  const form = useIncidentClose(props);
  return (
    <Section
      title={t("incidents.workspace.close")}
      description={t("incidents.workspace.requiredEvidence", { count: form.requiredEvidence })}
    >
      <div className={styles.actions}>
        <IncidentDraftField {...form.field} />
        <IncidentEvidence {...form.evidence} />
        {!form.confirmation.isEnabled && (
          <p className="m-0 text-label text-ink-2">{t("incidents.workspace.closeBlocked")}</p>
        )}
        <IncidentActionConfirmation action="close" {...form.confirmation} />
      </div>
    </Section>
  );
}
