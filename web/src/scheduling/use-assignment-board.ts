import { useQuery } from "@tanstack/react-query";
import { useLayoutEffect, useState } from "react";
import { useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { useApiClient } from "../api/ApiClientProvider";
import { useCan } from "../session/use-can";
import { useMe } from "../session/use-me";
import { useSessionIdentity } from "../session/use-session-identity";
import { useToast } from "../ui/toast-context";
import { loadTable } from "./load-table";
import { weekLoadsOptions } from "./scheduling-queries";
import { assignmentBoardOptions, isAssignmentBlocked } from "./assignment-query";
import { ASSIGNMENT_PAGE_SIZE, ASSIGNMENT_TABLE, ASSIGNMENT_TABLE_SCOPE } from "./assignment-table";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useCouriers } from "./use-directories";
import { useMoveQuadrant } from "./use-scheduling-writes";
import { daysOfWeek, planningWeek, todayIn } from "./week-dates";
import { DEFAULT_TIME_ZONE } from "../format/time-zone";

type Row = Schemas["Assignment"];

function loadState(isError: boolean, isPending: boolean): "loading" | "error" | "ready" {
  if (isError) return "error";
  return isPending ? "loading" : "ready";
}

/** A move replaces its card's parent; restore focus after the refreshed DOM is committed. */
function useMovedQuadrantFocus(rows: readonly Row[], isFetching: boolean, isPlaceholder: boolean) {
  const [focusedQuadrant, setFocusedQuadrant] = useState<string | null>(null);
  useLayoutEffect(() => {
    if (focusedQuadrant === null || isFetching || isPlaceholder) return;
    const trigger =
      document.getElementById(`move-trigger-${focusedQuadrant}`) ??
      document.getElementById("assignment-order");
    trigger?.focus();
    setFocusedQuadrant(null);
  }, [focusedQuadrant, rows, isFetching, isPlaceholder]);
  return setFocusedQuadrant;
}

export interface BoardColumn {
  /** `null` is the column of quadrants nobody covers. */
  courier: string | null;
  name: string;
  rows: Row[];
  /** Pending points of the busiest day of the week, against the daily target. */
  peak: number;
  weekPending: number;
  target: number;
}

/** Couriers as columns with their quadrants, load against target, moves with undo, drag state. */
export function useAssignmentBoard() {
  const { t } = useTranslation();
  const client = useApiClient();
  const identity = useSessionIdentity();
  const can = useCan();
  const me = useMe();
  const { showToast } = useToast();
  const move = useMoveQuadrant();
  const [dragging, setDragging] = useState<string | null>(null);
  const search: Record<string, string | undefined> = useSearch({ strict: false });
  const controller = useTableUrlState(ASSIGNMENT_TABLE, ASSIGNMENT_TABLE_SCOPE);
  const today = todayIn(me.organization?.timezone ?? DEFAULT_TIME_ZONE);
  const week = planningWeek(search["week"], today, me.organization?.epi_week ?? "iso");
  const days = daysOfWeek(week);
  const query = useQuery(assignmentBoardOptions(client, identity, controller.state));
  const weekLoads = useQuery(weekLoadsOptions(client, identity, week, days));
  const rows = query.data?.results ?? [];
  const focusMovedQuadrant = useMovedQuadrantFocus(rows, query.isFetching, query.isPlaceholderData);
  const { nameOf, ids } = useCouriers(rows.flatMap((row) => (row.courier ? [row.courier] : [])));
  const loads = loadTable(days, weekLoads.data);
  const peakOf = (id: string) => Math.max(0, ...days.map((day) => loads.get(id)?.get(day) ?? 0));
  const pendingOf = (id: string) =>
    days.reduce((sum, day) => sum + (loads.get(id)?.get(day) ?? 0), 0);
  const columns: BoardColumn[] = [
    ...ids
      .map((id) => ({
        courier: id,
        name: nameOf(id),
        rows: rows.filter((row) => row.courier === id),
        peak: peakOf(id),
        weekPending: pendingOf(id),
        target: rows.find((row) => row.courier === id)?.target ?? weekLoads.data?.[0]?.target ?? 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  ];
  const unassigned = rows.filter((row) => row.courier === null);
  const options = ids.map((id) => ({ value: id, label: nameOf(id) }));

  const moveTo = (row: Row, courier: string | null, isUndo = false) => {
    if (
      row.courier === courier ||
      !can("schedule.manage") ||
      query.isPlaceholderData ||
      isAssignmentBlocked(row)
    )
      return;
    move.mutate(
      { expected_revision: row.revision, quadrant_id: row.quadrant, courier_id: courier },
      {
        onSuccess: (result) => {
          focusMovedQuadrant(row.quadrant);
          const name = nameOf(courier);
          const message = isUndo
            ? t(courier === null ? "scheduling.assign.undoneNone" : "scheduling.assign.undone", {
                code: row.code,
                name,
              })
            : t(courier === null ? "scheduling.assign.movedNone" : "scheduling.assign.moved", {
                code: row.code,
                name,
              });
          showToast({
            message,
            tone: "success",
            ...(isUndo
              ? {}
              : {
                  action: {
                    label: t("scheduling.assign.undo"),
                    onAction: () => {
                      moveTo({ ...row, courier, revision: result.revision }, row.courier, true);
                    },
                  },
                }),
          });
        },
      },
    );
  };
  return {
    isPending: query.isPending,
    isRefreshing: query.isFetching && !query.isPending,
    isPlaceholder: query.isPlaceholderData,
    isError: query.isError,
    refetch: () => void query.refetch(),
    rows,
    columns,
    unassigned,
    options,
    controller,
    week,
    paging:
      query.data === undefined
        ? undefined
        : {
            mode: "page" as const,
            page: controller.state.page,
            pageSize: ASSIGNMENT_PAGE_SIZE,
            count: query.data.count,
          },
    isLoadError: weekLoads.isError,
    loadState: loadState(weekLoads.isError, weekLoads.isPending),
    retryLoad: () => void weekLoads.refetch(),
    canMove: can("schedule.manage"),
    savingId: move.isPending ? move.variables.quadrant_id : null,
    dragging,
    startDrag: setDragging,
    endDrag: () => {
      setDragging(null);
    },
    moveTo,
    nameOf,
  };
}

export type AssignmentBoard = ReturnType<typeof useAssignmentBoard>;
