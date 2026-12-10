import { useTranslation } from "react-i18next";
import { InlineNotice } from "../../ui/InlineNotice";
import type { VisibilityFailure } from "./visibility-query";

/** A refused publish: the stale revision and the generic failure; `parts` errors sit on their field. */
export function VisibilityFailureNotice({ failure }: { failure: VisibilityFailure | null }) {
  const { t } = useTranslation();
  if (failure?.kind !== "conflict" && failure?.kind !== "failed") return null;
  return (
    <div role="alert">
      {failure.kind === "conflict" ? (
        <InlineNotice tone="warning">{t("trainings.visibility.conflict")}</InlineNotice>
      ) : (
        <InlineNotice tone="critical">{t("trainings.visibility.failed")}</InlineNotice>
      )}
    </div>
  );
}
