import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { ApiError } from "@wolbachia/api-client";
import { History } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import { OpenRecordLink } from "../components/kit/OpenRecordLink";
import { RecordPage } from "../components/kit/RecordPage";
import { Section } from "../components/kit/Section";
import { StatusBadge } from "../components/kit/StatusBadge";
import { Timeline } from "../components/kit/Timeline";
import { useSessionIdentity } from "../session/use-session-identity";
import { useBreadcrumbLabel } from "../shell/breadcrumb-labels";
import { Button } from "../ui/Button";
import { buttonVariants } from "../ui/button-variants";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";
import { StateFrame } from "../ui/StateFrame";
import { historyOptions, isRecordType } from "./discovery-query";
import type { RecordType } from "./discovery-query";
import { ownScreen } from "./record-links";
import { useHistoryEntries } from "./use-history-entries";

function useHistory(type: RecordType | undefined, code: string | undefined) {
  const identity = useSessionIdentity();
  const query = useInfiniteQuery({
    ...historyOptions(useApiClient(), identity, { type: type ?? "", code: code ?? "" }),
    enabled: identity.isSettled && type !== undefined && code !== undefined,
  });
  const isMissing =
    type === undefined || (query.error instanceof ApiError && query.error.status === 404);
  return { query, isMissing, entries: query.data?.pages.flatMap((page) => page.results) ?? [] };
}

type HistoryModel = ReturnType<typeof useHistory>;

function TimelineSection({ model }: { model: HistoryModel }) {
  const { t } = useTranslation();
  const title = t("discovery.history.timeline");
  const entries = useHistoryEntries(model.entries);
  const { query } = model;
  return (
    <Section title={title}>
      {entries.length === 0 ? (
        <StateFrame icon={History} message={t("discovery.history.empty")} />
      ) : (
        <Timeline label={title} entries={entries} />
      )}
      {query.hasNextPage && (
        <div className="mt-4">
          <Button
            variant="secondary"
            loading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {t("discovery.history.loadMore")}
          </Button>
        </div>
      )}
    </Section>
  );
}

function HistoryBody({ model }: { model: HistoryModel }) {
  const { t } = useTranslation();
  const { query } = model;
  if (model.isMissing)
    return <StateFrame icon={History} message={t("discovery.history.notFound")} />;
  if (query.isError)
    return (
      <ErrorState message={t("discovery.history.loadError")} onRetry={() => void query.refetch()} />
    );
  if (query.data === undefined) return <CardSkeleton />;
  return <TimelineSection model={model} />;
}

function HistoryActions({ type, code }: { type?: RecordType; code: string }) {
  const { t } = useTranslation();
  const own = type === undefined ? null : ownScreen(type, code);
  return (
    <>
      <Link to="/search" className={buttonVariants({ variant: "secondary" })}>
        {t("discovery.history.backToSearch")}
      </Link>
      {own && <OpenRecordLink link={own} />}
    </>
  );
}

/** W4 Universal record history: the timeline of any record, newest first. */
export function RecordHistoryPage() {
  const { t } = useTranslation();
  const { recordType, code = "" } = useParams({ strict: false });
  const type = isRecordType(recordType) ? recordType : undefined;
  const model = useHistory(type, code || undefined);
  const isVoided = model.query.data?.pages[0]?.record.is_voided === true;
  const kind =
    type === undefined ? t("discovery.history.timeline") : t(`discovery.typeOne.${type}`);
  // The type segment reads as its name ("Lote"), never the raw API value ("lot").
  useBreadcrumbLabel(`/records/${recordType ?? ""}`, kind);
  return (
    <RecordPage
      kind={kind}
      code={code}
      status={isVoided ? <StatusBadge domain="record" state="voided" /> : undefined}
      actions={<HistoryActions type={type} code={code} />}
    >
      <HistoryBody model={model} />
    </RecordPage>
  );
}
