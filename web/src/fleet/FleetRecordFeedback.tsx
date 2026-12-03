import { Refreshing } from "../ui/Refreshing";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../ui/ErrorState";
interface FleetRecordFeedbackProps {
  error: unknown;
  isRefreshing: boolean;
  onRetry: () => void;
}
/** Refresh and read failure, between the record header and its body (as W29); nothing otherwise. */
export function FleetRecordFeedback({ error, isRefreshing, onRetry }: FleetRecordFeedbackProps) {
  const { t } = useTranslation();
  return (
    <>
      {isRefreshing && <Refreshing />}
      {error !== null && (
        <ErrorState error={error} onRetry={onRetry}>
          <p className="m-0 text-label text-ink-2">{t("fleet.record.refreshRequired")}</p>
        </ErrorState>
      )}
    </>
  );
}
