import { useTranslation } from "react-i18next";
import { QuickView, QuickViewPanel } from "../../components/kit/QuickView";
import type { ReviewScope } from "./review-query";
import { ReviewRecord } from "./ReviewRecord";

/** The review item in `?peek=<id>`: facts, original record, decisions and the decision form. */
export function ReviewQuickView({ scope }: { scope: ReviewScope }) {
  const { t } = useTranslation();
  return (
    <QuickView kind={t("reviews.workspace.title")}>
      {(id) => (
        <QuickViewPanel title={t("reviews.workspace.detail")}>
          <ReviewRecord key={id} scope={scope} id={id} />
        </QuickViewPanel>
      )}
    </QuickView>
  );
}
