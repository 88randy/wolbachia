import { useTranslation } from "react-i18next";
import type { TimelineEntry } from "../components/kit/Timeline";
import { useFormatDateTime } from "../format/use-format-date-time";
import type { HistoryEntry } from "./discovery-query";
import { HistoryEntryDetail } from "./HistoryEntryDetail";
import { historyText } from "./history-text";

/** W4 entries for the kit `Timeline`: what happened, when, and a void in the critical tone. */
export function useHistoryEntries(entries: readonly HistoryEntry[]): TimelineEntry[] {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  return entries.map((entry) => {
    const text = historyText(entry.kind, entry.params);
    return {
      id: `${entry.source_type}-${entry.source_id}`,
      title: t(text.key, text.params),
      dateTime: entry.occurred_at,
      when: formatDateTime(entry.occurred_at),
      detail: <HistoryEntryDetail entry={entry} />,
      tone: entry.kind === "record.void" ? "critical" : "info",
    };
  });
}
