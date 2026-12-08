import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@wolbachia/api-client";
import { useState } from "react";
import { useApiClient } from "../../api/ApiClientProvider";
import { invalidateInventory } from "../inventory-query";
import { useGuardedCall } from "../scan-stock/use-guarded-call";
import { fetchLotLabelPdf, saveBlob } from "./label-server";
import type { LotLabelRequest } from "./label-server";

/** What printing needs to know about a lot: the server decides a reprint from its own receipts. */
export interface PrintableLot {
  id: string;
  code: string;
  label_state: "unlabeled" | "printed" | "reprinted" | "applied" | null;
}

export type PrintState =
  | { status: "idle" }
  | { status: "busy" }
  | { status: "done"; codes: string[] }
  | { status: "failed"; isReasonMissing: boolean };

/** A lot that already has a receipt is a reprint, so the server wants a reason. */
export const isReprint = (lot: PrintableLot) =>
  lot.label_state !== null && lot.label_state !== "unlabeled";

export interface PrintJob {
  lots: readonly PrintableLot[];
  copies: number;
  paper: LotLabelRequest["paper"];
  reason?: LotLabelRequest["reason"];
}

type LotOutcome = { status: "stale" | "ok" } | { status: "failed"; isReasonMissing: boolean };

/** One lot: ask the server for its PDF (which records the print) and hand it to the browser. */
function usePrintLot() {
  const client = useApiClient();
  const call = useGuardedCall();
  return async (lot: PrintableLot, job: PrintJob): Promise<LotOutcome> => {
    const reason = isReprint(lot) ? job.reason : undefined;
    const request = { id: lot.id, quantity: job.copies, paper: job.paper, reason };
    const outcome = await call((signal) => fetchLotLabelPdf(client, request, signal));
    if (outcome === undefined) return { status: "stale" };
    if (!outcome.ok) {
      const code = outcome.error instanceof ApiError ? outcome.error.code : "";
      return { status: "failed", isReasonMissing: code === "label_reprint_reason_required" };
    }
    saveBlob(outcome.value, `${lot.code}-labels.pdf`);
    return { status: "ok" };
  };
}

/**
 * Prints lot labels through the server, one PDF per lot, in order. Each PDF is downloaded as it
 * arrives; the first failure stops the job (lots already printed keep their receipt) and the
 * lists refresh either way, so every label state on screen is the server's.
 */
export function useLotLabelPrint() {
  const printLot = usePrintLot();
  const cache = useQueryClient();
  const [state, setState] = useState<PrintState>({ status: "idle" });
  const print = async (job: PrintJob) => {
    setState({ status: "busy" });
    const done: string[] = [];
    for (const lot of job.lots) {
      const outcome = await printLot(lot, job);
      if (outcome.status === "stale") return;
      if (outcome.status === "failed") {
        await invalidateInventory(cache);
        setState({ status: "failed", isReasonMissing: outcome.isReasonMissing });
        return;
      }
      done.push(lot.code);
    }
    await invalidateInventory(cache);
    setState({ status: "done", codes: done });
  };
  return { state, print };
}
export type LotLabelPrint = ReturnType<typeof useLotLabelPrint>;
