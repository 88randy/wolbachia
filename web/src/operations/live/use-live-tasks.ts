import { useQuery } from "@tanstack/react-query";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import type { TableQueryConfig } from "../../data-table/table-types";
import { todayIn } from "../../format/time-zone";
import { useApiClient } from "../../api/ApiClientProvider";
import { useSessionIdentity } from "../../session/use-session-identity";
import { scheduleOptions } from "../../scheduling/scheduling-queries";
import { useTaskClock } from "../../scheduling/use-task-clock";
import { weekStartOf } from "../../scheduling/week-dates";

export const LIVE_TASK_TABLE: TableQueryConfig = {
  paging: "page",
  pageSize: 10,
  filters: [],
  sortableIds: [],
  supportsVoided: false,
};
const REFRESH_MS = 30_000;

/** Read only the visible page for this courier; completion refreshes alongside live shifts. */
export function useLiveTasks(courier: string) {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const clock = useTaskClock();
  const today = todayIn(clock.timeZone, new Date(clock.now));
  const week = weekStartOf(today, clock.convention);
  const controller = useTableUrlState(LIVE_TASK_TABLE, { prefix: `tasks_${courier}_${week}_` });
  const options = scheduleOptions(client, identity, {
    week,
    courier,
    page: controller.state.page,
    pageSize: LIVE_TASK_TABLE.pageSize,
  });
  const query = useQuery({ ...options, refetchInterval: REFRESH_MS });
  return { clock, controller, query };
}
