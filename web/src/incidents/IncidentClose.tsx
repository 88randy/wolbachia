import { useTranslation } from "react-i18next";
import { Cluster } from "../components/kit/Cluster";
import { FieldGrid } from "../components/kit/FieldGrid";
import { Section } from "../components/kit/Section";
import { Stack } from "../components/kit/Stack";
import type { IncidentActionProps } from "./IncidentComment";
import type { IncidentScope } from "./incidents-query";
import { IncidentEvidence } from "./IncidentEvidence";
import { IncidentDraftField } from "./IncidentDraftField";
import { IncidentActionConfirmation } from "./IncidentActionConfirmation";
import { useIncidentClose } from "./use-incident-close";

/** Reason and evidence side by side; what is missing on the left of the close button. */
export function IncidentClose(props: IncidentActionProps & { scope: IncidentScope }) {
  const { t } = useTranslation();
  const form = useIncidentClose(props);
  return (
    <Section
      title={t("incidents.workspace.close")}
      description={t("incidents.workspace.requiredEvidence", { count: form.requiredEvidence })}
    >
      <Stack>
        <FieldGrid>
          <IncidentDraftField {...form.field} />
          <IncidentEvidence {...form.evidence} />
        </FieldGrid>
        <Cluster justify="end" gap="sm">
          {!form.confirmation.isEnabled && (
            <p className="m-0 min-w-0 flex-1 text-label text-ink-2">
              {t("incidents.workspace.closeBlocked")}
            </p>
          )}
          <IncidentActionConfirmation action="close" {...form.confirmation} />
        </Cluster>
      </Stack>
    </Section>
  );
}
