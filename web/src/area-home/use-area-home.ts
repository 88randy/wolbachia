import type { UseQueryResult } from "@tanstack/react-query";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import type { ComponentProps } from "react";
import type { Inbox, InboxItem } from "../components/kit/Inbox";
import type { Stage } from "../components/kit/StatusStrip";
import type { AreaShortcut } from "../components/kit/ShortcutList";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useFormatNumber } from "../format/use-formatters";
import { useCan } from "../session/use-can";
import type { AreaDef, InboxRow, InboxSource, ShortcutDef, StageDef, ValueRead } from "./area-def";
import { useAreaReads } from "./use-area-reads";

type Translate = (key: MessageKey) => string;
type Lookup<T> = (key: string) => UseQueryResult<T> | undefined;

function readsOf(stage: StageDef): ValueRead[] {
  return [stage.value, stage.sub?.value, stage.badge?.value].filter(
    (read): read is ValueRead => read !== undefined,
  );
}

function retryOf(query: UseQueryResult | undefined, label: string) {
  if (!query?.isError) return undefined;
  return { label, onRetry: () => void query.refetch() };
}

interface Tools {
  t: Translate;
  formatNumber: (value: number) => string;
  values: Lookup<number | null>;
}

function badgeOf(def: StageDef, { t, values, formatNumber }: Tools): Stage["badge"] {
  const count = def.badge && values(def.badge.value.key)?.data;
  if (!def.badge || !count) return undefined;
  const { tone, labelKey, shortKey, link } = def.badge;
  const text = `${formatNumber(count)} ${t(shortKey)}`;
  return { tone, count: text, label: `${t(labelKey)}: ${formatNumber(count)}`, link };
}

function subOf(def: StageDef, { t, values, formatNumber }: Tools): string | undefined {
  const count = def.sub && values(def.sub.value.key)?.data;
  if (!def.sub || count === undefined || count === null) return undefined;
  return `${t(def.sub.labelKey)}: ${formatNumber(count)}`;
}

function toStage(def: StageDef, tools: Tools): Stage {
  const { t } = tools;
  const query = tools.values(def.value.key);
  const isMissing = query?.data === null;
  return {
    id: def.id,
    label: t(def.labelKey),
    unit: t(def.unitKey),
    link: def.link,
    value: query?.data ?? undefined,
    unavailable: isMissing ? t(def.unavailableKey ?? "kit.strip.unavailable") : undefined,
    error: retryOf(query, t("kit.strip.retry")),
    sub: subOf(def, tools),
    badge: badgeOf(def, tools),
  };
}

interface RowTools {
  t: Translate;
  format: (iso: string) => string;
}

function toItems(source: InboxSource, rows: readonly InboxRow[], { t, format }: RowTools) {
  return rows.map((row): InboxItem => ({
    id: `${source.kind}-${row.id}`,
    kind: source.kind,
    tone: source.tone,
    code: row.code,
    title: t(source.titleKey),
    meta: row.at === undefined ? undefined : format(row.at),
    action: { label: t(source.actionKey), link: row.link },
  }));
}

function useInbox(
  def: AreaDef,
  allowed: (permissions: readonly string[]) => boolean,
): ComponentProps<typeof Inbox> | undefined {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const sources = (def.inbox?.sources ?? []).filter((source) => allowed(source.permissions));
  const rows = useAreaReads(`${def.id}:inbox`, sources);
  const failed = sources.filter((source) => rows.get(source.key)?.isError);
  const first = sources[0];
  // No readable source: no inbox (an empty one would read as "all clear").
  if (!def.inbox || !first) return undefined;
  return {
    title: t(def.inbox.titleKey),
    viewAll: first.viewAll,
    kinds: sources.map((source) => ({ id: source.kind, label: t(source.actionKey) })),
    items: sources.flatMap((source) =>
      toItems(source, rows.get(source.key)?.data ?? [], { t, format }),
    ),
    isLoading: sources.some((source) => rows.get(source.key)?.isPending),
    error:
      failed.length === 0
        ? undefined
        : {
            label: t("kit.inbox.error"),
            onRetry: () => {
              for (const source of failed) void rows.get(source.key)?.refetch();
            },
          },
  };
}

/** The area's other screens this profile may open, translated for the shortcut list. */
export function useShortcuts(defs: readonly ShortcutDef[]): AreaShortcut[] {
  const { t } = useTranslation();
  const can = useCan();
  return defs
    .filter((shortcut) => shortcut.permissions.some((code) => can(code)))
    .map((shortcut) => ({
      id: shortcut.id,
      label: t(shortcut.labelKey),
      description: shortcut.descriptionKey && t(shortcut.descriptionKey),
      link: shortcut.link,
    }));
}

/**
 * The model of a count-based area home: only the stages, inbox sources and shortcuts this profile
 * may read (CLAUDE.md: no permission, hidden and never fetched), each figure from its own read.
 */
export function useAreaHome(def: AreaDef) {
  const { t } = useTranslation();
  const can = useCan();
  const formatNumber = useFormatNumber();
  const allowed = (permissions: readonly string[]) => permissions.some((code) => can(code));
  const stageDefs = def.stages.filter((stage) => allowed(stage.permissions));
  const values = useAreaReads(def.id, stageDefs.flatMap(readsOf));
  const tools: Tools = { t, formatNumber, values: (key) => values.get(key) };
  return {
    stages: stageDefs.map((stage) => toStage(stage, tools)),
    inbox: useInbox(def, allowed),
    shortcuts: useShortcuts(def.shortcuts),
  };
}
