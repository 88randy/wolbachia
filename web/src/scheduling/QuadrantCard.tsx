import { GripVertical, LoaderCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { cn } from "@/lib/utils";
import { QuickViewButton } from "../components/kit/QuickViewButton";
import { CenterChip } from "./CenterChip";
import { MoveQuadrantDialog } from "./MoveQuadrantDialog";
import { isAssignmentBlocked } from "./assignment-query";

type Row = Schemas["Assignment"];

interface CardProps {
  row: Row;
  options: readonly { value: string; label: string }[];
  canMove: boolean;
  isSaving: boolean;
  isDragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onMove: (courierId: string | null) => void;
}

function CardHeading(props: { row: Row; canDrag: boolean; isSaving: boolean }) {
  const { t } = useTranslation();
  const { row, canDrag, isSaving } = props;
  return (
    <div className="flex items-start gap-2">
      {canDrag && (
        <GripVertical
          aria-hidden="true"
          className="mt-0.5 size-4 flex-none text-ink-3"
          data-testid="drag-handle"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-section-title leading-6 font-semibold text-ink">{row.code}</span>
        <span className="mt-0.5 flex">
          <CenterChip id={row.center_id} />
        </span>
      </div>
      {isSaving && (
        <span className="inline-flex items-center gap-1 text-xs text-ink-2" role="status">
          <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
          {t("scheduling.assign.saving")}
        </span>
      )}
      <QuickViewButton code={row.code} />
    </div>
  );
}

function CardNotes({ row, isBlocked }: { row: Row; isBlocked: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      {isBlocked && <p className="m-0 text-xs text-warning-fg">{t("scheduling.assign.blocked")}</p>}
      {row.blockers.some((blocker) => blocker.code === "unassigned") && (
        <p className="m-0 text-xs text-warning-fg">{t("scheduling.assign.unassignedHelp")}</p>
      )}
    </>
  );
}

/** One quadrant: drag it to another courier, or use the keyboard-friendly "Mover a…". */
export function QuadrantCard(props: CardProps) {
  const { row, options, canMove, isSaving, isDragging, onDragStart, onDragEnd, onMove } = props;
  const isBlocked = isAssignmentBlocked(row);
  const canDrag = canMove && !isSaving && !isBlocked;
  return (
    <li
      draggable={canDrag}
      onDragStart={(event) => {
        event.dataTransfer.setData("text/plain", row.quadrant);
        event.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 shadow-card",
        canDrag && "cursor-grab active:cursor-grabbing",
        isDragging && "opacity-50",
      )}
    >
      <CardHeading row={row} canDrag={canDrag} isSaving={isSaving} />
      <CardNotes row={row} isBlocked={isBlocked} />
      {canMove && (
        <MoveQuadrantDialog {...{ row, options, isSaving, onMove }} isDisabled={!canDrag} />
      )}
    </li>
  );
}
