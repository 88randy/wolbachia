import { useTranslation } from "react-i18next";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { ErrorState } from "../../ui/ErrorState";
import { KpiSkeleton } from "../../ui/KpiSkeleton";

/** First load of a dashboard: figure and chart skeletons, or the error with retry. */
export function DashboardLoadState({
  isError,
  retry,
  figures = 4,
}: {
  isError: boolean;
  retry: () => void;
  /** Skeleton tiles to reserve; 0 for pages without figures. */
  figures?: number;
}) {
  const { t } = useTranslation();
  if (isError) return <ErrorState message={t("analytics.state.loadError")} onRetry={retry} />;
  return (
    <div role="status" aria-label={t("states.loading.label")} className="flex flex-col gap-6">
      {figures > 0 && <KpiSkeleton cells={figures} announce={false} />}
      <CardSkeleton announce={false} />
    </div>
  );
}
