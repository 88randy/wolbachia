import { useTranslation } from "react-i18next";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";
import { Link } from "@tanstack/react-router";
import { useCan } from "../session/use-can";
import { buttonVariants } from "../ui/button-variants";
import { EmptyState } from "../ui/EmptyState";
import type { TableController } from "../data-table/table-types";
import { CourierColumn } from "./CourierColumn";
import type { AssignmentBoard } from "./use-assignment-board";

/** No quadrants yet (with the way to them) versus none for these filters. */
function BoardEmpty({ controller }: { controller: TableController }) {
  const { t } = useTranslation();
  const can = useCan();
  if (controller.hasActiveFilters)
    return <EmptyState kind="noResults" onAction={controller.clearFilters} />;
  return (
    <EmptyState
      kind="noData"
      message={`${t("scheduling.assign.empty")} ${t("scheduling.assign.emptyHelp")}`}
      action={
        can("quadrant.read") && (
          <Link to="/quadrants" className={buttonVariants({ variant: "secondary" })}>
            {t("scheduling.assign.emptyAction")}
          </Link>
        )
      }
    />
  );
}

export function AssignmentBoardContent({ board }: { board: AssignmentBoard }) {
  const { t } = useTranslation();
  if (board.isError) return <ErrorState onRetry={board.refetch} />;
  if (board.isPending) return <CardSkeleton />;
  if (board.rows.length === 0) return <BoardEmpty controller={board.controller} />;
  const unassigned = {
    courier: null,
    name: board.nameOf(null),
    rows: board.unassigned,
    peak: 0,
    weekPending: 0,
    target: 0,
  };
  return (
    <>
      <p className="m-0 text-[13px] text-ink-2">{t("scheduling.assign.pendingNote")}</p>
      <div className="grid min-w-0 items-start gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,17rem),1fr))]">
        {board.unassigned.length > 0 && <CourierColumn column={unassigned} board={board} />}
        {board.columns.map((column) => (
          <CourierColumn key={column.courier} column={column} board={board} />
        ))}
      </div>
    </>
  );
}
