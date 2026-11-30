import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import type { DataTableColumn } from "../../data-table/table-types";
import { useFormatCalendarDate } from "../../format/use-formatters";
import { TaskLateness } from "../../scheduling/TaskLateness";
import type { TaskClock } from "../../scheduling/task-lateness";
import { StatusPill } from "../../ui/StatusPill";

/** Keep the task identity, due date and status readable inside the live courier card. */
export function useLiveTaskColumns(clock: TaskClock): DataTableColumn<Schemas["Task"]>[] {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  return [
    {
      id: "task",
      headerKey: "live.tasks.title",
      cell: (task) => (
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="min-w-0 break-all">{task.code}</span>
          <span>{formatDay(task.date)}</span>
          {task.is_completed ? (
            <StatusPill tone="success">{t("mobile.calendar.statusDone")}</StatusPill>
          ) : (
            <TaskLateness task={task} clock={clock} />
          )}
        </span>
      ),
    },
  ];
}
