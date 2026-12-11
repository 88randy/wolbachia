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

function useBoardData() {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const me = useMe();
  const search: Record<string, string | undefined> = useSearch({ strict: false });
  const controller = useTableUrlState(ASSIGNMENT_TABLE, ASSIGNMENT_TABLE_SCOPE);
  const today = todayIn(me.organization?.timezone ?? DEFAULT_TIME_ZONE);
  const week = planningWeek(search["week"], today, me.organization?.epi_week ?? "iso");
  const days = daysOfWeek(week);
  const query = useQuery(assignmentBoardOptions(client, identity, controller.state));
  const weekLoads = useQuery(weekLoadsOptions({ client, identity }, week, { days }));
  return { controller, week, days, query, weekLoads, rows: query.data?.results ?? [] };
}

type BoardData = ReturnType<typeof useBoardData>;

function useBoardColumns(data: BoardData) {
  const { rows, days, weekLoads } = data;
  const { nameOf, ids } = useCouriers(rows.flatMap((row) => (row.courier ? [row.courier] : [])));
  const loads = loadTable(days, weekLoads.data);
  const peakOf = (id: string) => Math.max(0, ...days.map((day) => loads.get(id)?.get(day) ?? 0));
  const pendingOf = (id: string) =>
    days.reduce((sum, day) => sum + (loads.get(id)?.get(day) ?? 0), 0);
  const columns: BoardColumn[] = ids
    .map((id) => ({
      courier: id,
      name: nameOf(id),
      rows: rows.filter((row) => row.courier === id),
      peak: peakOf(id),
      weekPending: pendingOf(id),
      target: rows.find((row) => row.courier === id)?.target ?? weekLoads.data?.[0]?.target ?? 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const unassigned = rows.filter((row) => row.courier === null);
  const options = ids.map((id) => ({ value: id, label: nameOf(id) }));
  return { columns, unassigned, options, nameOf };
}

type NameOf = ReturnType<typeof useBoardColumns>["nameOf"];

function useMovedMessage(nameOf: NameOf) {
  const { t } = useTranslation();
  return (row: Row, courier: string | null, isUndo: boolean) => {
    const name = nameOf(courier);
    const none = courier === null;
    if (isUndo)
      return t(none ? "scheduling.assign.undoneNone" : "scheduling.assign.undone", {
        code: row.code,
        name,
      });
    return t(none ? "scheduling.assign.movedNone" : "scheduling.assign.moved", {
      code: row.code,
      name,
    });
  };
}

function useMovedToast(nameOf: NameOf) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const messageOf = useMovedMessage(nameOf);
  return (row: Row, courier: string | null, undo: (() => void) | undefined) => {
    const action = undo && { label: t("scheduling.assign.undo"), onAction: undo };
    showToast({
      message: messageOf(row, courier, undo === undefined),
      tone: "success",
      ...(action ? { action } : {}),
    });
  };
}

function useBoardMove(data: BoardData, nameOf: NameOf) {
  const can = useCan();
  const move = useMoveQuadrant();
  const toast = useMovedToast(nameOf);
  const { query, rows } = data;
  const focusMoved = useMovedQuadrantFocus(rows, query.isFetching, query.isPlaceholderData);
  const moveTo = (row: Row, courier: string | null, isUndo = false) => {
    if (row.courier === courier || !can("schedule.manage")) return;
    if (query.isPlaceholderData || isAssignmentBlocked(row)) return;
    const input = {
      expected_revision: row.revision,
      quadrant_id: row.quadrant,
      courier_id: courier,
    };
    move.mutate(input, {
      onSuccess: (result) => {
        focusMoved(row.quadrant);
        const back = () => {
          moveTo({ ...row, courier, revision: result.revision }, row.courier, true);
        };
        toast(row, courier, isUndo ? undefined : back);
      },
    });
  };
  const savingId = move.isPending ? move.variables.quadrant_id : null;
  return { moveTo, canMove: can("schedule.manage"), savingId };
}

function boardPaging(data: BoardData) {
  const { query, controller } = data;
  if (query.data === undefined) return undefined;
  return {
    mode: "page" as const,
    page: controller.state.page,
    pageSize: ASSIGNMENT_PAGE_SIZE,
    count: query.data.count,
  };
}

/** Couriers as columns with their quadrants, load against target, moves with undo, drag state. */
export function useAssignmentBoard() {
  const [dragging, setDragging] = useState<string | null>(null);
  const data = useBoardData();
  const { query, weekLoads, controller } = data;
  const board = useBoardColumns(data);
  const move = useBoardMove(data, board.nameOf);
  return {
    isPending: query.isPending,
    isRefreshing: query.isFetching && !query.isPending,
    isPlaceholder: query.isPlaceholderData,
    isError: query.isError,
    refetch: () => void query.refetch(),
    rows: data.rows,
    controller,
    week: data.week,
    paging: boardPaging(data),
    isLoadError: weekLoads.isError,
    loadState: loadState(weekLoads.isError, weekLoads.isPending),
    retryLoad: () => void weekLoads.refetch(),
    dragging,
    startDrag: setDragging,
    endDrag: () => {
      setDragging(null);
    },
    ...board,
    ...move,
  };
}

export type AssignmentBoard = ReturnType<typeof useAssignmentBoard>;
