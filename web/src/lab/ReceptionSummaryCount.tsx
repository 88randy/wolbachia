import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../ui/ErrorState";
import { Skeleton } from "../ui/Skeleton";
import { useReceptionSummary } from "./use-reception-summary";
import type { ReceptionSummaryCountProps } from "./use-reception-summary";

/** One saved view with its server count ("Recibidas 47"), linking to the list that gave it. */
export function ReceptionSummaryCount(props: ReceptionSummaryCountProps) {
  const { t } = useTranslation();
  const summary = useReceptionSummary(props);
  if (summary.error) return <ErrorState onRetry={summary.retry} />;
  return (
    <Link
      to="/lab/bags"
      search={summary.search}
      aria-busy={summary.isRefreshing || undefined}
      className="inline-flex h-8 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-label font-semibold text-ink shadow-xs hover:border-action hover:text-action-strong"
    >
      {t(summary.labelKey)}{" "}
      {summary.value === undefined ? (
        <Skeleton className="h-3 w-6" />
      ) : (
        <span className="font-mono text-action-strong tabular-nums">{summary.value}</span>
      )}
    </Link>
  );
}
