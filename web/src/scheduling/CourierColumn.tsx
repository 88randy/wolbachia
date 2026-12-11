import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { LoadMeter } from "./LoadMeter";
import { QuadrantCard } from "./QuadrantCard";
import type { AssignmentBoard, BoardColumn } from "./use-assignment-board";

interface ColumnProps {
  column: BoardColumn;
  board: AssignmentBoard;
}

function useColumnDrop({ column, board }: ColumnProps) {
  const [isOver, setIsOver] = useState(false);
  const canDrop = board.canMove && !board.isPlaceholder && board.dragging !== null;
  const handlers = {
    onDragOver: (event: DragEvent) => {
      if (!canDrop) return;
      event.preventDefault();
      setIsOver(true);
    },
    onDragLeave: () => {
      setIsOver(false);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setIsOver(false);
      const row = board.rows.find((item) => item.quadrant === board.dragging);
      board.endDrag();
      if (row) board.moveTo(row, column.courier);
    },
  };
  return { isOver, handlers };
}

function ColumnTitle(props: { id: string; column: BoardColumn }) {
  const { t } = useTranslation();
  return (
    <h2 id={props.id} className="m-0 text-section-title font-semibold text-ink">
      {props.column.courier === null ? (
        <span className="inline-flex items-center gap-1.5">
          <TriangleAlert aria-hidden="true" className="size-4 text-warning-fg" />
          {t("scheduling.assign.unassignedTitle")}
        </span>
      ) : (
        props.column.name
      )}
    </h2>
  );
}

function ColumnHeader({ column, board }: ColumnProps) {
  const { t } = useTranslation();
  const headingId = `col-${column.courier ?? "none"}`;
  return (
    <header className="flex flex-col gap-3 px-1">
      <div className="flex flex-col gap-0.5">
        <ColumnTitle id={headingId} column={column} />
        <span className="text-xs text-ink-2 tabular-nums">
          {t("scheduling.assign.columnSummary", { count: column.rows.length })}
        </span>
      </div>
      {column.courier === null ? (
        <p className="m-0 text-xs text-warning-fg">{t("scheduling.assign.unassignedHelp")}</p>
      ) : (
        <LoadMeter
          state={board.loadState}
          name={column.name}
          peak={column.peak}
          target={column.target}
          weekPending={column.weekPending}
        />
      )}
    </header>
  );
}

function ColumnRows({ column, board, isOver }: ColumnProps & { isOver: boolean }) {
  const { t } = useTranslation();
  const options = board.options.filter((option) => option.value !== column.courier);
  return (
    <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
      {column.rows.map((row) => (
        <QuadrantCard
          key={row.quadrant}
          row={row}
          canMove={board.canMove && !board.isPlaceholder}
          isSaving={board.savingId === row.quadrant}
          isDragging={board.dragging === row.quadrant}
          options={options}
          onDragStart={() => {
            board.startDrag(row.quadrant);
          }}
          onDragEnd={board.endDrag}
          onMove={(courier) => {
            board.moveTo(row, courier);
          }}
        />
      ))}
      {column.rows.length === 0 && (
        <li className="rounded-xl border border-dashed border-line-strong p-4 text-center text-label text-ink-2">
          {isOver ? t("scheduling.assign.columnDrop") : t("scheduling.assign.columnEmpty")}
        </li>
      )}
    </ul>
  );
}

/** One courier: name, load against target, and the quadrants they cover. A drop target. */
export function CourierColumn({ column, board }: ColumnProps) {
  const { isOver, handlers } = useColumnDrop({ column, board });
  return (
    <section
      aria-labelledby={`col-${column.courier ?? "none"}`}
      {...handlers}
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-2xl border border-transparent bg-surface-muted p-3",
        column.courier === null && "border-warning-fg/40 bg-warning-bg/40",
        isOver && "border-action ring-2 ring-action",
      )}
    >
      <ColumnHeader column={column} board={board} />
      <ColumnRows column={column} board={board} isOver={isOver} />
    </section>
  );
}
