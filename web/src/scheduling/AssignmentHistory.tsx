import { useInfiniteQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { useApiClient } from "../api/ApiClientProvider";
import { Timeline } from "../components/kit/Timeline";
import type { TimelineEntry } from "../components/kit/Timeline";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useSessionIdentity } from "../session/use-session-identity";
import { Button } from "../ui/Button";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";
import { StateFrame } from "../ui/StateFrame";
import { assignmentHistoryOptions } from "./assignment-history-query";
import { useCourierNames } from "./use-directories";

type Version = Schemas["AssignmentHistory"];

function useEntries(versions: readonly Version[]): TimelineEntry[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const nameOf = useCourierNames(
    versions
      .flatMap((row) => [row.courier, row.previous_courier, row.created_by])
      .filter((id): id is string => id !== null),
  );
  return versions.map((row) => ({
    id: row.id,
    title: t("scheduling.history.moved", {
      from: nameOf(row.previous_courier),
      to: nameOf(row.courier),
    }),
    dateTime: row.valid_from,
    when: format(row.valid_from),
    detail: t(row.created_by ? "scheduling.history.byRevision" : "scheduling.history.revision", {
      name: row.created_by ? nameOf(row.created_by) : "",
      revision: row.revision,
    }),
    tone: row.courier === null ? "warning" : "info",
  }));
}

/** W25 quick view body: who moved this quadrant to whom, when and at which revision. */
export function AssignmentHistory({ quadrant }: { quadrant: string }) {
  const { t } = useTranslation();
  const query = useInfiniteQuery(
    assignmentHistoryOptions(useApiClient(), useSessionIdentity(), quadrant),
  );
  const entries = useEntries(query.data?.pages.flatMap((page) => page.results) ?? []);
  const title = t("scheduling.history.title");
  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />;
  if (query.data === undefined) return <CardSkeleton />;
  if (entries.length === 0)
    return <StateFrame icon={History} message={t("scheduling.history.empty")} />;
  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <h3 className="m-0 text-label font-semibold text-ink">{title}</h3>
      <Timeline label={title} entries={entries} />
      {query.hasNextPage && (
        <div>
          <Button
            variant="secondary"
            loading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {t("discovery.history.loadMore")}
          </Button>
        </div>
      )}
    </section>
  );
}
