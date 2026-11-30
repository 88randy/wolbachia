import { useTranslation } from "react-i18next";
import { StatusPill } from "../ui/StatusPill";
import { taskLateness } from "./task-lateness";
import type { TaskClock } from "./task-lateness";

/** A completed task has no overdue badge; text and the pill's icon carry pending status. */
export function TaskLateness({
  task,
  clock,
}: {
  task: { date: string; is_completed: boolean };
  clock: TaskClock;
}) {
  const { t } = useTranslation();
  const lateness = taskLateness(task, clock);
  if (lateness === null) return null;
  return <StatusPill tone="warning">{t(lateness.key, { count: lateness.count })}</StatusPill>;
}
