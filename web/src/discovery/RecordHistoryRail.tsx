import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import { Timeline } from "../components/kit/Timeline";
import type { TimelineEntry } from "../components/kit/Timeline";
import { useApiClient } from "../api/ApiClientProvider";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useSessionIdentity } from "../session/use-session-identity";
import { Skeleton } from "../ui/Skeleton";
import { historyOptions } from "./discovery-query";
import type { HistoryEntry, RecordType } from "./discovery-query";
import { historyText } from "./history-text";

/** Entries shown in the rail; the full timeline is the W4 history page. */
const RAIL_ENTRIES = 6;

function useEntries(entries: readonly HistoryEntry[]): TimelineEntry[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return entries.slice(0, RAIL_ENTRIES).map((entry) => {
    const text = historyText(entry.kind, entry.params);
    const author = entry.author && t("discovery.history.by", { name: entry.author.username });
    const reason = entry.reason && t("discovery.history.reason", { reason: entry.reason });
    return {
      id: `${entry.source_type}-${entry.source_id}`,
      title: t(text.key, text.params),
      dateTime: entry.occurred_at,
      when: format(entry.occurred_at),
      detail: [author, reason].filter(Boolean).join("\n") || undefined,
      tone: entry.kind === "record.void" ? "critical" : "neutral",
    };
  });
}

/**
 * The `history` slot of `RecordPage` for the discovery record types: the latest events of
 * `GET /records/{type}/{code}/history/` and a link to the full W4 timeline. Nothing renders while
 * the record has no history (no placeholder text) or the read fails (the page stays usable).
 */
export function RecordHistoryRail({ type, code }: { type: RecordType; code: string }) {
  const { t } = useTranslation();
  const client = useApiClient();
  const identity = useSessionIdentity();
  const query = useInfiniteQuery(historyOptions(client, identity, { type, code }));
  const entries = useEntries(query.data?.pages.flatMap((page) => page.results) ?? []);
  if (query.isError || (query.data && entries.length === 0)) return null;
  return (
    <Section
      title={t("discovery.history.timeline")}
      actions={
        <Link
          to="/records/$recordType/$code"
          params={{ recordType: type, code }}
          className="text-label font-medium text-action-strong"
        >
          {t("kit.inbox.viewAll")}
        </Link>
      }
    >
      {query.data ? (
        <Timeline entries={entries} label={t("discovery.history.timeline")} />
      ) : (
        <Skeleton />
      )}
    </Section>
  );
}
