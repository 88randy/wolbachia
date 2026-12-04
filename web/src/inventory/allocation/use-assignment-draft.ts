import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { MessageKey } from "@wolbachia/i18n";
import { reportSessionError } from "../../session/session-events";
import { quantityUnits } from "../transfers/transfer-quantities";
import { findLot } from "./allocation-query";
import type { AllocationScope } from "./allocation-query";
import type { IntentDraft, ReviseDraft } from "./allocation-intent";
import type { DeliveredLine } from "./delivery-compare";

export type ScanState = "idle" | "loading" | "notFound" | "duplicate" | "failed";
interface Context {
  courierId: string;
  date: string;
}

/** What one scanned code does to the draft: a new line, or the reason it was refused. */
async function scanOutcome(
  scope: AllocationScope,
  request: { code: string; lines: readonly DeliveredLine[] },
  signal: AbortSignal,
): Promise<{ state: ScanState; line?: DeliveredLine }> {
  const lot = await findLot(scope, request.code, signal);
  if (!lot) return { state: "notFound" };
  const isPieceTracked = lot.supply_version.identity_kind === "piece";
  if (!isPieceTracked && request.lines.some((line) => line.lotId === lot.id))
    return { state: "duplicate" };
  const line = {
    key: crypto.randomUUID(),
    lotId: lot.id,
    lotCode: lot.code,
    supplyVersionId: lot.supply_version_id,
    quantity: isPieceTracked ? "1" : "",
    isPieceTracked,
    pieceId: null,
  };
  return { state: "idle", line };
}

function assignmentBlockers(originId: string, lines: readonly DeliveredLine[]): MessageKey[] {
  const hasBadQuantity = lines.some((line) => (quantityUnits(line.quantity) ?? 0n) === 0n);
  const hasMissingPiece = lines.some((line) => line.isPieceTracked && !line.pieceId);
  const pieceIds = lines.flatMap((line) => (line.pieceId ? [line.pieceId] : []));
  const hasDuplicatePiece = new Set(pieceIds).size !== pieceIds.length;
  return [
    ...(originId === "" ? (["allocation.assignment.blockerOrigin"] as const) : []),
    ...(lines.length === 0 ? (["allocation.assignment.blockerLines"] as const) : []),
    ...(hasBadQuantity ? (["allocation.assignment.blockerQuantity"] as const) : []),
    ...(hasMissingPiece ? (["allocation.piece.required"] as const) : []),
    ...(hasDuplicatePiece ? (["allocation.piece.duplicate"] as const) : []),
  ];
}

function assignDraft(context: Context, originId: string, lines: readonly DeliveredLine[]) {
  const draft: IntentDraft = {
    target: { kind: "assign" },
    body: {
      command_id: crypto.randomUUID(),
      courier_id: context.courierId,
      origin_id: originId,
      date: context.date,
      lines: lines.map((line) => ({
        id: line.key,
        lot_id: line.lotId,
        piece_id: line.pieceId ?? null,
        unit_version_id: line.supplyVersionId,
        quantity: line.quantity,
      })),
    },
  };
  return draft;
}

function reviseDraftOf(
  saved: { id: string; revision: number },
  lines: readonly DeliveredLine[],
): ReviseDraft {
  return {
    target: { kind: "revise", assignmentId: saved.id },
    body: {
      command_id: crypto.randomUUID(),
      expected_revision: saved.revision,
      lines: lines.map((line) => ({
        id: crypto.randomUUID(), // every revision writes new rows: a line id is never reused

        lot_id: line.lotId,
        piece_id: line.pieceId ?? null,
        unit_version_id: line.supplyVersionId,
        quantity: line.quantity,
      })),
    },
  };
}

function useScan(
  scope: AllocationScope,
  lines: readonly DeliveredLine[],
  setLines: Dispatch<SetStateAction<DeliveredLine[]>>,
) {
  const cache = useQueryClient();
  const [scan, setScan] = useState<ScanState>("idle");
  async function addLot(code: string) {
    const guard = scope.beginWrite();
    if (guard.isStale() || code.trim() === "") return;
    setScan("loading");
    try {
      const outcome = await scanOutcome(scope, { code: code.trim(), lines }, guard.signal);
      if (guard.isStale() || !scope.isCurrentRead()) return;
      setScan(outcome.state);
      const line = outcome.line;
      if (line) setLines((current) => [...current, line]);
    } catch (error) {
      if (guard.isStale() || !scope.isCurrentRead()) return;
      setScan("failed");
      reportSessionError(error, cache);
    }
  }
  return { scan, addLot };
}

function useEditedLines() {
  const [capture, replaceCapture] = useState({ lines: [] as DeliveredLine[], hasEdits: false });
  const setLines: Dispatch<SetStateAction<DeliveredLine[]>> = (next) => {
    replaceCapture((current) => ({
      lines: typeof next === "function" ? next(current.lines) : next,
      hasEdits: true,
    }));
  };
  const hydrateLines = (next: DeliveredLine[]) => {
    replaceCapture({ lines: next, hasEdits: false });
  };
  return { ...capture, setLines, hydrateLines };
}

function useDraftLines() {
  const capture = useEditedLines();
  const { setLines } = capture;
  const setQuantity = (key: string, quantity: string) => {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, quantity } : line)));
  };
  const removeLine = (key: string) => {
    setLines((current) => current.filter((line) => line.key !== key));
  };
  const setPiece = (
    key: string,
    piece: { pieceId: string; supplyVersionId: string; pieceCode: string },
  ) => {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...piece } : line)));
  };
  return { ...capture, setQuantity, removeLine, setPiece };
}
/** Delivery scans resolve a lot code and retain exactly one identity per piece line. */
export function useAssignmentDraft(scope: AllocationScope, context: Context) {
  const capture = useDraftLines();
  const { lines, setLines } = capture;
  const [originId, changeOriginId] = useState("");
  const scan = useScan(scope, lines, setLines);
  const blockers = assignmentBlockers(originId, lines);
  const setOriginId = (next: string) => {
    changeOriginId(next);
    setLines((current) => current.map((line) => ({ ...line, pieceId: null, pieceCode: null })));
  };
  const hydrate = (saved: { origin_id: string }, next: DeliveredLine[]) => {
    changeOriginId(saved.origin_id);
    capture.hydrateLines(next);
  };
  return {
    ...capture,
    ...scan,
    originId,
    blockers,
    setOriginId,
    hydrate,
    draft: () => (blockers.length > 0 ? null : assignDraft(context, originId, lines)),
    revision: (saved: { id: string; revision: number }) =>
      blockers.length > 0 ? null : reviseDraftOf(saved, lines),
  };
}
export type AssignmentDraft = ReturnType<typeof useAssignmentDraft>;
