import type { MessageKey } from "@wolbachia/i18n";
import { useQuery } from "@tanstack/react-query";
import { statusOf } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import type { ComponentProps } from "react";
import type { Inbox, InboxItem } from "../components/kit/Inbox";
import type { Stage } from "../components/kit/StatusStrip";
import { homeSummaryOptions } from "../discovery/discovery-query";
import type { HomeSummary } from "../discovery/discovery-query";
import { openRecord } from "../discovery/record-links";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useCan } from "../session/use-can";
import { useSessionIdentity } from "../session/use-session-identity";
import { HOME_STAGES } from "./home-cards";
import type { HomeStageConfig } from "./home-cards";

type Translate = (key: MessageKey, options?: Record<string, unknown>) => string;
type Retry = Stage["error"];

interface StageTools {
  summary: HomeSummary | undefined;
  t: Translate;
  error: Retry;
}

function toStage(config: HomeStageConfig, { summary, t, error }: StageTools): Stage {
  const valueOf = (card: string) => summary?.cards.find((entry) => entry.key === card)?.value;
  const badge = config.badge && valueOf(config.badge.card);
  return {
    id: config.card,
    label: t(config.labelKey),
    unit: t(config.unitKey),
    link: config.link,
    value: valueOf(config.card),
    error,
    sub:
      config.sub &&
      summary &&
      `${t(config.sub.labelKey)}: ${String(valueOf(config.sub.card) ?? 0)}`,
    badge:
      config.badge && badge
        ? {
            tone: config.badge.tone,
            count: `${String(badge)} ${t(config.badge.shortKey)}`,
            label: `${t(config.badge.labelKey)}: ${String(badge)}`,
            link: config.badge.link,
          }
        : undefined,
  };
}

/** The registry label of a severity; an unknown one (a newer server) shows as sent. */
function severityLabel(severity: string, t: Translate): string {
  const status = statusOf("incidentSeverity", severity);
  return status ? t(status.labelKey) : severity;
}

function useHomeInbox(summary: HomeSummary | undefined) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const critical = new Set(summary?.critical.map((item) => item.code));
  const rows = [
    ...(summary?.critical ?? []).map((item) => ({ item, kind: "critical" as const })),
    ...(summary?.attention ?? [])
      .filter((item) => !critical.has(item.code))
      .map((item) => ({ item, kind: "attention" as const })),
  ];
  const kinds = [
    { id: "critical", label: t("incidents.severity.critical") },
    { id: "attention", label: t("discovery.home.overdueTag") },
  ];
  const items = rows.map(({ item, kind }): InboxItem => ({
    id: `${item.type}-${item.code}`,
    kind,
    tone: kind === "critical" ? "critical" : "warning",
    code: item.code,
    title: severityLabel(item.severity, t),
    meta: item.deadline
      ? t("discovery.home.dueBy", { date: format(item.deadline) })
      : t("discovery.home.noDeadline"),
    action: { label: t("hub.card.open"), link: openRecord(item.type, item.code) },
  }));
  return { kinds, items };
}

/**
 * W2 (issue 450): the strip and inbox come from `GET /home/summary/` only. Without `home.read`
 * (couriers) the summary is never requested and the page shows only the area shortcuts.
 */
export function useHomeModel() {
  const { t } = useTranslation();
  const can = useCan();
  const canRead = can("home.read");
  const options = homeSummaryOptions(useApiClient(), useSessionIdentity());
  const summary = useQuery({ ...options, enabled: options.enabled && canRead });
  const data = summary.data;
  const error = summary.isError
    ? { label: t("discovery.home.loadError"), onRetry: () => void summary.refetch() }
    : undefined;
  const present = (config: HomeStageConfig) =>
    data === undefined || data.cards.some((card) => card.key === config.card);
  const inbox = useHomeInbox(data);
  return {
    support: data?.support?.contact,
    stages: HOME_STAGES.filter(present).map((config) =>
      toStage(config, { summary: data, t, error }),
    ),
    /** The critical and overdue records as an inbox; `undefined` without `home.read`. */
    inbox: (title: string): ComponentProps<typeof Inbox> | undefined =>
      canRead
        ? {
            title,
            ...inbox,
            isLoading: summary.isPending,
            error,
            viewAll: { to: "/incidents", search: { state: "open" } },
          }
        : undefined,
  };
}
