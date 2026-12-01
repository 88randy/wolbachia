import { useTranslation } from "react-i18next";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";
import { KpiSkeleton } from "../ui/KpiSkeleton";

export function W53LoadState({ isError, retry }: { isError: boolean; retry: () => void }) {
  const { t } = useTranslation();
  return isError ? (
    <ErrorState message={t("analytics.state.loadError")} onRetry={retry} />
  ) : (
    <>
      <KpiSkeleton cells={6} />
      <CardSkeleton announce={false} />
    </>
  );
}
