import { StatusBadge } from "@/components/kit/StatusBadge";
import type { Schemas } from "@wolbachia/api-client";
import type { DataTableColumn } from "../../data-table/table-types";
import { useFormatCalendarDate } from "../../format/use-formatters";
import { TaskLateness } from "../../scheduling/TaskLateness";
import type { TaskClock } from "../../scheduling/task-lateness";

/** Keep the task identity, due date and status readable inside the live courier card. */
export function useLiveTaskColumns(clock: TaskClock): DataTableColumn<Schemas["Task"]>[] {
  const formatDay = useFormatCalendarDate();
  return [
    {
      id: "task",
      headerKey: "live.tasks.task",
      cell: (task) => (
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="min-w-0 break-all">{task.code}</span>
          <span>{formatDay(task.date)}</span>
          {task.is_completed ? (
            <StatusBadge domain="courierRecord" state="done" />
          ) : (
            <TaskLateness task={task} clock={clock} />
          )}
        </span>
      ),
    },
  ];
}
