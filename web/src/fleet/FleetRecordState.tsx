import { useTranslation } from "react-i18next";
import { PageShell } from "../components/kit/PageShell";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";

/** W21 before a verified record: the skeleton, or the error with its retry. */
export function FleetRecordState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <PageShell>
      {error !== null ? (
        <ErrorState error={error} onRetry={onRetry}>
          <p className="m-0 text-label text-ink-2">{t("fleet.record.refreshRequired")}</p>
        </ErrorState>
      ) : (
        <CardSkeleton />
      )}
    </PageShell>
  );
}
