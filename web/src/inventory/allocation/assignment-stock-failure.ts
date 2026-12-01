import { ApiError } from "@wolbachia/api-client";
import type { DeliveredLine } from "./delivery-compare";

export interface AssignmentStockFailure {
  lotId: string;
  pieceId: string | null;
}

/** Stock conflicts carry genuine stock identities, never a translated server message. */
export function assignmentStockFailure(error: unknown): AssignmentStockFailure | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const blocker = error.envelope?.blocked_by?.find(
    (entry) => entry.reason === "supply_insufficient_stock",
  );
  const params = blocker?.params;
  const lotId: unknown = params?.["lot_id"];
  const pieceId: unknown = params?.["piece_id"];
  if (typeof lotId !== "string") return undefined;
  return { lotId, pieceId: typeof pieceId === "string" ? pieceId : null };
}

export function hasStockFailure(failure: AssignmentStockFailure | undefined, line: DeliveredLine) {
  return failure?.lotId === line.lotId && failure.pieceId === (line.pieceId ?? null);
}
