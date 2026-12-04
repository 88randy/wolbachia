import type { Schemas } from "@wolbachia/api-client";
import { quantityText, quantityUnits } from "../transfers/transfer-quantities";
import type { AssignmentDraft } from "./use-assignment-draft";

export type Assignment = Schemas["SupplyAssignmentRead"];
type Line = Assignment["lines"][number];

function lineSignature(line: Line) {
  return [line.lot_id, line.piece_id, line.unit_version_id, quantityUnits(line.quantity)].join(":");
}

/** Revision rows have new ids, so compare their retained stock identities and exact quantities. */
export function changedAssignmentLines(before: Assignment, after: Assignment) {
  const previous = new Set(before.lines.map(lineSignature));
  const current = new Set(after.lines.map(lineSignature));
  return [
    ...before.lines
      .filter((line) => !current.has(lineSignature(line)))
      .map((line) => ({ line, isRemoved: true })),
    ...after.lines
      .filter((line) => !previous.has(lineSignature(line)))
      .map((line) => ({ line, isRemoved: false })),
  ];
}

/** Accepting a saved version is the only operation that replaces the editable capture. */
export function hydrateAssignment(
  saved: Assignment,
  lots: readonly Schemas["Lot"][],
  draft: AssignmentDraft,
) {
  draft.hydrate(
    saved,
    saved.lines.map((line) => ({
      key: line.id,
      lotId: line.lot_id,
      lotCode: lots.find((lot) => lot.id === line.lot_id)?.code ?? "",
      supplyVersionId: line.unit_version_id,
      pieceId: line.piece_id,
      pieceCode: line.piece_code ?? null,
      isPieceTracked: line.piece_id !== null,
      quantity: quantityText(quantityUnits(line.quantity) ?? 0n),
    })),
  );
}
