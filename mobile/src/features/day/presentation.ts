import type { MessageKey } from "@wolbachia/i18n";
import type { BadgeTone } from "../../ui/Badge.tsx";
import type { IconName } from "../../ui/icon-paths.ts";
import type { DayTask } from "./domain.ts";
import type { Locale } from "@wolbachia/i18n";
import type { Translate } from "../../i18n/translate.ts";
import { scheduledWeekday, timingMessage } from "./task-timing.ts";
export interface MarkerState {
  readonly tone: BadgeTone;
  readonly icon: IconName;
  readonly key: MessageKey;
  readonly params?: Readonly<Record<string, string | number>>;
}
/** Native markers and list badges use the same icon/text state so color never carries meaning alone. */
export function markerState(row: DayTask, locale: Locale = "es-MX"): MarkerState {
  if (row.completion === "complete")
    return { tone: "success", icon: "check", key: "mobile.day.doneStatus" };
  if (row.timing?.kind === "future")
    return {
      tone: "info",
      icon: "calendar",
      key: "field.day.scheduledFor",
      params: { day: scheduledWeekday(row.currentDate ?? row.task.date, locale) },
    };
  if (row.timing?.kind === "missed")
    return { tone: "warning", icon: "alert", key: "mobile.calendar.statusMissed" };
  if (row.completion === "unknown")
    return { tone: "neutral", icon: "clock", key: "mobile.day.unknownStatus" };
  if (row.task.action === "relocate")
    return { tone: "neutral", icon: "move", key: "mobile.day.relocateStatus" };
  return { tone: "info", icon: "clock", key: "mobile.day.pendingStatus" };
}
export const ACTION_KEYS: Readonly<Record<DayTask["task"]["action"], MessageKey>> = {
  place: "field.day.actionPlace",
  check: "field.day.actionCheck",
  replace: "mobile.day.replace",
  relocate: "mobile.day.relocate",
  remove: "mobile.day.remove",
  release: "field.day.actionRelease",
};

/** The next task keeps its lateness visible even when it replaces the ordinary route card. */
export function taskSummary(
  row: DayTask,
  copy: { readonly t: Translate; readonly locale: Locale },
): string {
  const timing = timingMessage(row, copy.locale);
  const action = copy.t(ACTION_KEYS[row.task.action]);
  return timing ? `${action} · ${copy.t(timing.key, timing.params)}` : action;
}
/** [ASSUMPTION] Fixture summary codes until the history producer publishes its vocabulary. */
export const HISTORY_KEYS: Readonly<Record<string, MessageKey>> = {
  ok: "mobile.day.historyOk",
  dry: "mobile.day.historyDry",
};
