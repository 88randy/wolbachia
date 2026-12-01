import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import { InlineNotice } from "../../ui/InlineNotice";
import { AssignmentRevisionLines } from "./AssignmentRevisionLines";
import type { AssignmentPanelState } from "./use-assignment-panel";

/** The newer server lines are reviewed before either capture can adopt their revision. */
export function AssignmentRevisionNotice({ panel }: { panel: AssignmentPanelState }) {
  const { t } = useTranslation();
  if (!panel.revision.hasConflict) return null;
  return (
    <section aria-label={t("allocation.revision.title")} aria-live="polite">
      <InlineNotice tone="warning">
        <p>{t("allocation.revision.changed")}</p>
        <AssignmentRevisionLines panel={panel} />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={panel.revision.keepDraft}>
            {t("allocation.revision.keepDraft")}
          </Button>
          <Button variant="secondary" onClick={panel.revision.loadSaved}>
            {t("allocation.revision.loadSaved")}
          </Button>
        </div>
      </InlineNotice>
    </section>
  );
}
