import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "../api/ApiClientProvider";
import { useCan } from "../session/use-can";
import { useMe } from "../session/use-me";
import { useSessionIdentity } from "../session/use-session-identity";
import { cycleSteps, isWaitingForOthers, nextStep, weekFacts } from "./cycle-status";
import type { CycleFacts } from "./cycle-status";
import {
  assignmentsOptions,
  interventionsOptions,
  risksOptions,
  weekLoadsOptions,
} from "./scheduling-queries";
import { daysOfWeek, todayIn, weekStartOf } from "./week-dates";
import { DEFAULT_TIME_ZONE } from "../format/time-zone";

const FIRST_ROW = { page: 1, filters: {} };

/** The reads behind the cycle of one epi week; the interventions read is optional. */
function useWeekReads(week: string, days: readonly string[]) {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const scope = { client, identity };
  const can = useCan();
  const enabled = can("schedule.read");
  return {
    risk: useQuery({ ...risksOptions(scope, week, { state: FIRST_ROW, pageSize: 1 }), enabled }),
    assignments: useQuery({ ...assignmentsOptions(client, identity), enabled }),
    loads: useQuery({ ...weekLoadsOptions(scope, week, { days }), enabled }),
    interventions: useQuery({
      ...interventionsOptions(scope, { state: FIRST_ROW, pageSize: 1 }),
      enabled: can("intervention.read"),
    }),
  };
}

type WeekReads = ReturnType<typeof useWeekReads>;

/** The figures of the week; a read still loading counts as zero (the screen shows skeletons). */
function factsOf(reads: WeekReads, days: readonly string[], today: string) {
  const rows = reads.assignments.data?.results ?? [];
  const unassigned = rows.filter((row) => row.courier === null);
  const facts: CycleFacts = {
    riskCount: reads.risk.data?.count ?? 0,
    quadrantCount: rows.length,
    unassignedCount: unassigned.length,
    interventionCount: reads.interventions.data?.count ?? 0,
    ...weekFacts(days, reads.loads.data ?? [], today),
  };
  return { facts, unassigned };
}

/** Today and the start of its epi week, in the organization's zone and convention. */
function useCurrentWeek() {
  const { organization } = useMe();
  const today = todayIn(organization?.timezone ?? DEFAULT_TIME_ZONE);
  return { today, week: weekStartOf(today, organization?.epi_week ?? "iso") };
}

/** How the current epi week is going, step by step: what the scheduling home shows. */
export function useCycleStatus() {
  const can = useCan();
  const { today, week } = useCurrentWeek();
  const days = daysOfWeek(week);
  const reads = useWeekReads(week, days);
  const required = [reads.risk, reads.assignments, reads.loads];
  const { facts, unassigned } = factsOf(reads, days, today);
  const steps = cycleSteps(facts);
  const abilities = { canImport: can("risk_import.apply"), canManage: can("schedule.manage") };
  return {
    week,
    facts,
    unassigned,
    next: nextStep(steps, abilities),
    isWaiting: isWaitingForOthers(steps, abilities),
    isLoading: can("schedule.read") && required.some((query) => query.isPending),
    isError: required.some((query) => query.isError),
    refetch: () => {
      for (const query of required) void query.refetch();
    },
  };
}
