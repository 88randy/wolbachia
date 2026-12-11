import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { useApiClient } from "../api/ApiClientProvider";
import { useMe } from "../session/use-me";
import { useSessionIdentity } from "../session/use-session-identity";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { loadTable } from "./load-table";
import { scheduleOptions, weekLoadsOptions } from "./scheduling-queries";
import { daysOfWeek, todayIn, planningWeek } from "./week-dates";
import { PLAN_PAGE_SIZE, PLAN_TABLE, PLAN_TABLE_SCOPE } from "./plan-table";
import { DEFAULT_TIME_ZONE } from "../format/time-zone";
import { centerIdentity, centerQuery } from "../centers/center-filter";

/** Pending points of days before today, and the first courier and day that still has some. */
function pastPending(days: readonly string[], loads: ReturnType<typeof loadTable>, today: string) {
  const cells = days
    .filter((date) => date < today)
    .flatMap((day) =>
      [...loads].map(([courier, byDay]) => ({ day, courier, load: byDay.get(day) ?? 0 })),
    );
  const first = cells.find((cell) => cell.load > 0);
  return {
    count: cells.reduce((sum, cell) => sum + cell.load, 0),
    first: first && { day: first.day, courier: first.courier },
  };
}

function usePlanDate() {
  const me = useMe();
  const search: Record<string, string | undefined> = useSearch({ strict: false });
  const convention = me.organization?.epi_week ?? "iso";
  const today = todayIn(me.organization?.timezone ?? DEFAULT_TIME_ZONE);
  const week = planningWeek(search["week"], today, convention);
  const days = useMemo(() => daysOfWeek(week), [week]);
  const requestedDay = search["day"];
  const fallbackDay = days.includes(today) ? today : week;
  const day = requestedDay && days.includes(requestedDay) ? requestedDay : fallbackDay;
  return { convention, today, week, days, day };
}

type PlanDate = ReturnType<typeof usePlanDate>;
type PlanController = ReturnType<typeof useTableUrlState>;

function usePlanLoads(date: PlanDate, controller: PlanController) {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const navigate = useNavigate();
  const urlCenter = controller.state.filters["center"];
  const filters = {
    quadrant: controller.state.filters["quadrant"],
    code: controller.state.filters["code"],
    ...centerQuery(identity, urlCenter),
  };
  const readIdentity = centerIdentity(identity, urlCenter);
  const { week, days, day } = date;
  const weekQuery = useQuery(
    weekLoadsOptions({ client, identity: readIdentity }, week, { days, filters }),
  );
  const loads = useMemo(() => loadTable(days, weekQuery.data), [weekQuery.data, days]);
  const requestedCourier = controller.state.filters["courier"];
  const selected =
    requestedCourier ?? [...loads.keys()].find((id) => (loads.get(id)?.get(day) ?? 0) > 0);
  useEffect(() => {
    if (selected && !requestedCourier) {
      void navigate({
        to: ".",
        search: (previous) => ({ ...previous, courier: selected }),
        replace: true,
      });
    }
  }, [navigate, selected, requestedCourier]);
  return { weekQuery, loads, selected, filters, readIdentity };
}

type PlanLoads = ReturnType<typeof usePlanLoads>;
type WeekQuery = PlanLoads["weekQuery"];
type DayTasks = ReturnType<typeof useDayTasks>;

function useDayTasks(date: PlanDate, controller: PlanController, loads: PlanLoads) {
  const client = useApiClient();
  const { selected, filters, readIdentity, weekQuery } = loads;
  const dayOptions = scheduleOptions(client, readIdentity, {
    week: date.week,
    day: date.day,
    ...(selected ? { courier: selected } : {}),
    ...filters,
    page: controller.state.page,
    pageSize: PLAN_PAGE_SIZE,
  });
  return useQuery({
    ...dayOptions,
    enabled: dayOptions.enabled && weekQuery.isSuccess && selected !== undefined,
  });
}

function dayFlags(dayTasks: DayTasks, weekQuery: WeekQuery, selected: string | undefined) {
  return {
    isTasksLoading: dayTasks.isPending && selected !== undefined,
    isRefreshing: dayTasks.isFetching || weekQuery.isFetching,
  };
}

function dayFacts(dayTasks: DayTasks, weekQuery: WeekQuery, selected: string | undefined) {
  const source = dayTasks.data ?? weekQuery.data?.[0];
  return {
    target: source?.target ?? 0,
    revision: source?.revision ?? 0,
    tasks: dayTasks.data?.results ?? [],
    ...dayFlags(dayTasks, weekQuery, selected),
  };
}

function weekFacts(weekQuery: WeekQuery) {
  return {
    taskCount: (weekQuery.data ?? []).reduce((sum, entry) => sum + entry.count, 0),
    isLoading: weekQuery.isPending,
    isError: weekQuery.isError,
  };
}

/** Week, day and courier of the plan, read from the address bar. */
export function usePlan() {
  const date = usePlanDate();
  const controller = useTableUrlState(PLAN_TABLE, PLAN_TABLE_SCOPE);
  const loads = usePlanLoads(date, controller);
  const dayTasks = useDayTasks(date, controller, loads);
  const { weekQuery, selected } = loads;
  return {
    ...date,
    ...dayFacts(dayTasks, weekQuery, selected),
    controller,
    paging: {
      mode: "page" as const,
      page: controller.state.page,
      pageSize: PLAN_PAGE_SIZE,
      count: dayTasks.data?.count ?? 0,
    },
    pastPending: pastPending(date.days, loads.loads, date.today),
    ...weekFacts(weekQuery),
    courier: selected,
    loads: loads.loads,
    isTasksError: dayTasks.isError,
    retryTasks: () => {
      void dayTasks.refetch();
    },
    refetch: () => {
      void weekQuery.refetch();
      void dayTasks.refetch();
    },
  };
}

export type Plan = ReturnType<typeof usePlan>;
