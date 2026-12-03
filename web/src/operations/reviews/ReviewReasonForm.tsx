import { useId } from "react";
import { useTranslation } from "react-i18next";
import { ReviewActions } from "./ReviewActions";
import { ReviewBlockReason } from "./ReviewBlockReason";
import { ReviewReasonField } from "./ReviewReasonField";
import { reviewEventKey } from "./review-event-label";
import type { ReviewRecordState } from "./use-review-record";
import styles from "./reviews.module.css";

export function ReviewReasonForm({ state }: { state: ReviewRecordState }) {
  const { t } = useTranslation();
  const reasonId = useId();
  const frame = JSON.stringify([
    state.review?.id ?? state.id,
    state.review?.decision_state.revision,
    state.reason,
  ]);
  return (
    <div className={styles.actions}>
      <ReviewReasonField state={state} />
      <ReviewBlockReason state={state} id={reasonId} />
      <div className="flex flex-wrap gap-3">
        <ReviewActions
          record={t(reviewEventKey(state.review?.event_type ?? ""))}
          frame={frame}
          canAccept={state.review?.evaluation.can_accept === true}
          canOpenIncident={state.scope.identity.permissions?.includes("incident.create") === true}
          isBlocked={state.isBlocked}
          describedBy={state.isBlocked ? reasonId : undefined}
          send={(action, extra = "") =>
            state.command.send(action, extra ? `${state.reason}\n${extra}` : state.reason)
          }
        />
      </div>
    </div>
  );
}
