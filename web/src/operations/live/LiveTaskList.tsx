import { useTranslation } from "react-i18next";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { pageTableData } from "../../data-table/table-data";
import { LIVE_TASK_TABLE, useLiveTasks } from "./use-live-tasks";
import { useLiveTaskColumns } from "./use-live-task-columns";

/** The server page remains visible as task completion and the local overdue clock change. */
export function LiveTaskList({ courier }: { courier: string }) {
  const { t } = useTranslation();
  const { clock, controller, query } = useLiveTasks(courier);
  const columns = useLiveTaskColumns(clock);
  return (
    <div className="min-w-0">
      <FilterBar controller={controller} />
      <DataTable
        embedded
        caption={t("live.tasks.title")}
        columns={columns}
        controller={controller}
        getRowId={(task) => task.id}
        data={pageTableData(query, controller.state.page, LIVE_TASK_TABLE.pageSize)}
      />
    </div>
  );
}
