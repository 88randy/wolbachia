import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import { ReviewReadContent } from "./ReviewReadContent";
import { ReviewReasonForm } from "./ReviewReasonForm";
import { ReviewCommandNotice } from "./ReviewCommandNotice";
import { useReviewRecord } from "./use-review-record";
import type { ReviewScope } from "./review-query";

/** The private draft survives replaceable reads, errors and same-identity reauthentication. */
export function ReviewRecord(props: { scope: ReviewScope; id: string }) {
  const { t } = useTranslation();
  const state = useReviewRecord(props);
  return (
    <div className="flex min-w-0 flex-col gap-4 text-label">
      <ReviewReadContent state={state} />
      {state.canDecide && <ReviewReasonForm state={state} />}
      {!state.isDenied && (
        <ReviewCommandNotice command={state.command} isReceiptObserved={state.isReceiptObserved} />
      )}
      <Button
        variant="secondary"
        size="sm"
        className="self-start"
        leadingIcon={<RefreshCw aria-hidden="true" />}
        disabled={state.command.isBusy || state.query.isFetching}
        onClick={() => {
          void state.refresh();
        }}
      >
        {t("reviews.workspace.refresh")}
      </Button>
    </div>
  );
}
