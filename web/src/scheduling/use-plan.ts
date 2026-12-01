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
import { useCenterChange } from "../centers/use-center-change";

/** Pending points of days before today, and the first courier and day that still has some. */
function pastPending(days: readonly string[], loads: ReturnType<typeof loadTable>, today: string) {
  let count = 0;
  let first: { day: string; courier: string } | undefined;
  for (const day of days.filter((date) => date < today)) {
    for (const [courier, byDay] of loads) {
      const load = byDay.get(day) ?? 0;
      count += load;
      if (load > 0 && first === undefined) first = { day, courier };
    }
  }
  return { count, first };
}

/** Week, day and courier of the plan, read from the address bar. */
export function usePlan() {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const me = useMe();
  const search: Record<string, string | undefined> = useSearch({ strict: false });
  const controller = useTableUrlState(PLAN_TABLE, PLAN_TABLE_SCOPE);
  const navigate = useNavigate();
  const changeCenter = useCenterChange([]);
  const today = todayIn(me.organization?.timezone ?? DEFAULT_TIME_ZONE);
  const week = planningWeek(search["week"], today, me.organization?.epi_week ?? "iso");
  const days = useMemo(() => daysOfWeek(week), [week]);
  const requestedDay = search["day"];
  const fallbackDay = days.includes(today) ? today : week;
  const day = requestedDay && days.includes(requestedDay) ? requestedDay : fallbackDay;

  const filters = {
    quadrant: controller.state.filters["quadrant"],
    code: controller.state.filters["code"],
  };
  const center = search["center"] || identity.activeCenter;
  const isOnlyAuthorizedCenter =
    me.scope.centers.mode === "selected" &&
    me.scope.centers.ids.length === 1 &&
    me.scope.centers.ids[0] === center;
  const isCenterUnsupported = Boolean(center) && !isOnlyAuthorizedCenter;
  const readIdentity = { ...identity, isSettled: identity.isSettled && !isCenterUnsupported };
  const weekQuery = useQuery(weekLoadsOptions(client, readIdentity, week, days, filters));
  const loads = useMemo(() => loadTable(days, weekQuery.data), [weekQuery.data, days]);
  const selected =
    controller.state.filters["courier"] ??
    [...loads.keys()].find((id) => (loads.get(id)?.get(day) ?? 0) > 0);
  const requestedCourier = controller.state.filters["courier"];
  useEffect(() => {
    if (selected && !requestedCourier) {
      void navigate({
        to: ".",
        search: (previous) => ({ ...previous, courier: selected }),
        replace: true,
      });
    }
  }, [navigate, selected, requestedCourier]);
  const dayOptions = scheduleOptions(client, readIdentity, {
    week,
    day,
    ...(selected ? { courier: selected } : {}),
    ...filters,
    page: controller.state.page,
    pageSize: PLAN_PAGE_SIZE,
  });
  const dayTasks = useQuery({
    ...dayOptions,
    enabled: dayOptions.enabled && weekQuery.isSuccess && selected !== undefined,
  });
  const first = weekQuery.data?.[0];
  const past = pastPending(days, loads, today);
  return {
    convention: me.organization?.epi_week ?? "iso",
    controller,
    isCenterUnsupported,
    viewAllCenters: () => {
      changeCenter("");
      void navigate({ to: ".", search: {} });
    },
    paging: {
      mode: "page" as const,
      page: controller.state.page,
      pageSize: PLAN_PAGE_SIZE,
      count: dayTasks.data?.count ?? 0,
    },
    pastPending: past,
    taskCount: (weekQuery.data ?? []).reduce((sum, entry) => sum + entry.count, 0),
    week,
    days,
    day,
    today,
    courier: selected,
    loads,
    isLoading: weekQuery.isPending,
    isError: weekQuery.isError,
    isTasksError: dayTasks.isError,
    retryTasks: () => {
      void dayTasks.refetch();
    },
    refetch: () => {
      void weekQuery.refetch();
      void dayTasks.refetch();
    },
    target: dayTasks.data?.target ?? first?.target ?? 0,
    revision: dayTasks.data?.revision ?? first?.revision ?? 0,
    tasks: dayTasks.data?.results ?? [],
    isTasksLoading: dayTasks.isPending && selected !== undefined,
    isRefreshing: dayTasks.isFetching || weekQuery.isFetching,
  };
}

export type Plan = ReturnType<typeof usePlan>;
