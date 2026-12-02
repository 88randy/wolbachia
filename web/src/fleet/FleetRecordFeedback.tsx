import { Refreshing } from "../ui/Refreshing";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../ui/ErrorState";
import styles from "./fleet.module.css";
interface FleetRecordFeedbackProps {
  error: unknown;
  isRefreshing: boolean;
  onRetry: () => void;
}
/** A regular refresh does not move the record's action buttons or replace its data. */
export function FleetRecordFeedback({ error, isRefreshing, onRetry }: FleetRecordFeedbackProps) {
  const { t } = useTranslation();
  return (
    <div className={styles.feedbackSlot}>
      {isRefreshing && <Refreshing />}
      {error !== null && (
        <ErrorState error={error} onRetry={onRetry}>
          <p className={styles.hint}>{t("fleet.record.refreshRequired")}</p>
        </ErrorState>
      )}
    </div>
  );
}
