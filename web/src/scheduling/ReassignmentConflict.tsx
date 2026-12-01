import { useTranslation } from "react-i18next";
import { InlineNotice } from "../ui/InlineNotice";
import { ErrorState } from "../ui/ErrorState";
import { CardSkeleton } from "../ui/CardSkeleton";
import { CurrentTaskOwners } from "./CurrentTaskOwners";
import type { useReassignmentConflict } from "./use-reassignment-conflict";

/** Names the new owners and completed tasks; never resends the failed command automatically. */
export function ReassignmentConflict({
  conflict,
}: {
  conflict: ReturnType<typeof useReassignmentConflict>;
}) {
  const { t } = useTranslation();
  if (!conflict.hasConflict) return null;
  return (
    <InlineNotice tone="warning">
      <div role="status">
        <p>{t("scheduling.reassign.review")}</p>
        <h3 className="text-sm font-semibold">{t("scheduling.reassign.owners")}</h3>
        {conflict.query.isError ? (
          <ErrorState
            onRetry={() => {
              void conflict.query.refetch();
            }}
          />
        ) : conflict.query.isPending ? (
          <CardSkeleton />
        ) : (
          <CurrentTaskOwners tasks={conflict.query.data} />
        )}
      </div>
    </InlineNotice>
  );
}
