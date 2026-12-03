import { ApiError } from "@wolbachia/api-client";
import type { DeliveredLine } from "./delivery-compare";

export interface AssignmentStockFailure {
  lotId: string;
  pieceId: string | null;
  pieceCode: string | null;
}

/** Stock conflicts carry genuine stock identities, never a translated server message. */
export function assignmentStockFailure(error: unknown): AssignmentStockFailure | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const blocker = error.envelope?.blocked_by?.find(
    (entry) => entry.reason === "supply_insufficient_stock",
  );
  const params = blocker?.params;
  const lotId = textParam(params, "lot_id");
  if (lotId === null) return undefined;
  return {
    lotId,
    pieceId: textParam(params, "piece_id"),
    pieceCode: textParam(params, "piece_code"),
  };
}

function textParam(params: Record<string, unknown> | undefined, name: string) {
  const value = params?.[name];
  return typeof value === "string" ? value : null;
}

export function hasStockFailure(failure: AssignmentStockFailure | undefined, line: DeliveredLine) {
  return failure?.lotId === line.lotId && failure.pieceId === (line.pieceId ?? null);
}
