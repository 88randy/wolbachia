import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { unwrap, ApiError } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import type { ChangeEvent } from "react";
import { inventoryFailure } from "../inventory-failure";
import type { InventoryFailure } from "../inventory-failure";
import { reportSessionError } from "../../session/session-events";
import { invalidateOrgScoped } from "../../session/org-scoped-query";
import type { Transfer, TransferScope } from "./transfer-query";
import type { useReceptionDraft } from "./use-reception-draft";
import { createScanQueue } from "./new/scan-queue";
import type { ScanQueue } from "./new/scan-queue";

type Reception = ReturnType<typeof useReceptionDraft>;
type Match = Schemas["TransferCodeMatch"];
type Pending = { code: string; quantity: string; revision: number; context: string };
function useScanInput() {
  const [scan, setScan] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [notice, setNotice] = useState("ready");
  const scanner = useRef<HTMLInputElement>(null);
  return { scan, setScan, quantity, setQuantity, notice, setNotice, scanner };
}
function useResolution() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [failure, setFailure] = useState<InventoryFailure>();
  const [isResolving, setResolving] = useState(false);
  return { matches, setMatches, failure, setFailure, isResolving, setResolving };
}
function useScannerRuntime(scope: TransferScope, transfer: Transfer, reception: Reception) {
  const input = useScanInput();
  const resolution = useResolution();
  const pending = useRef<Pending | undefined>(undefined);
  const gate = useRef<(() => void) | undefined>(undefined);
  const outstanding = useRef(0);
  const latest = useRef(transfer.revision);
  latest.current = transfer.revision;
  const cache = useQueryClient();
  return {
    scope,
    transfer,
    reception,
    ...input,
    ...resolution,
    pending,
    gate,
    outstanding,
    latest,
    cache,
  };
}
type Runtime = ReturnType<typeof useScannerRuntime>;
/** An open choice holds the queue (the next label waits for the person's answer or a cancel). */
function releaseGate(runtime: Runtime) {
  runtime.gate.current?.();
  runtime.gate.current = undefined;
}
function clearSelection(runtime: Runtime) {
  runtime.setMatches([]);
  runtime.pending.current = undefined;
  releaseGate(runtime);
}
function isCurrentSelection(runtime: Runtime) {
  const input = runtime.pending.current;
  return (
    input?.revision === runtime.transfer.revision &&
    input.context === runtime.scope.context &&
    runtime.scope.isCurrentRead()
  );
}
function record(runtime: Runtime, input: { code: string; quantity: string; lineId?: string }) {
  runtime.setNotice(runtime.reception.recordScan(runtime.transfer, input));
  clearSelection(runtime);
  runtime.scanner.current?.focus();
}
/** True when the answer is ambiguous and waits for an explicit choice. */
function acceptResolution(runtime: Runtime, result: Schemas["TransferCodeResolution"]): boolean {
  const input = runtime.pending.current;
  if (!input || result.revision !== input.revision || !isCurrentSelection(runtime)) return false;
  if (result.status === "ambiguous") {
    runtime.setMatches(result.matches);
    runtime.setNotice("ambiguous");
    return true;
  }
  const lineId = result.status === "expected" ? result.matches[0]?.line_id : undefined;
  record(runtime, { code: input.code, quantity: input.quantity, ...(lineId ? { lineId } : {}) });
  return false;
}
async function queryResolution(runtime: Runtime, guard: ReturnType<TransferScope["beginWrite"]>) {
  const { scope, transfer } = runtime;
  const input = runtime.pending.current;
  if (!input) return false;
  const result = unwrap(
    await scope.client.GET("/api/v1/transfers/{id}/resolve-code/", {
      params: {
        path: { id: transfer.id },
        query: { code: input.code, expected_revision: transfer.revision },
      },
      signal: guard.signal,
    }),
  );
  if (guard.isStale() || !scope.isCurrentRead() || runtime.latest.current !== transfer.revision)
    return false;
  return acceptResolution(runtime, result);
}
function publishFailure(runtime: Runtime, error: unknown) {
  runtime.setFailure(inventoryFailure(error));
  reportSessionError(error, runtime.cache);
  if (error instanceof ApiError && error.status === 409)
    void invalidateOrgScoped(runtime.cache, "transfers");
}
function settle(runtime: Runtime, guard: ReturnType<TransferScope["beginWrite"]>) {
  runtime.outstanding.current -= 1;
  if (runtime.outstanding.current === 0 && !guard.isStale() && runtime.scope.isCurrentRead())
    runtime.setResolving(false);
}
/** One queued label: stale ones (revision or context moved on) are dropped without a request. */
async function resolve(runtime: Runtime, input: Pending, signal: AbortSignal) {
  const { scope, transfer } = runtime;
  const guard = scope.beginWrite();
  try {
    const isStale = guard.isStale() || !scope.isCurrentRead() || signal.aborted;
    if (isStale || input.revision !== transfer.revision || input.context !== scope.context) return;
    runtime.setFailure(undefined);
    runtime.setMatches([]);
    runtime.pending.current = input;
    if (await queryResolution(runtime, guard))
      await new Promise<void>((release) => {
        runtime.gate.current = release;
      });
  } catch (error) {
    if (!guard.isStale() && scope.isCurrentRead()) publishFailure(runtime, error);
  } finally {
    settle(runtime, guard);
  }
}
/** Enter captures code and quantity now and clears the input: the next scan starts on an empty field. */
function enqueue(runtime: Runtime, queue: ScanQueue<Pending>, code: string) {
  const text = code.trim();
  if (text === "" || !runtime.scope.isCurrentRead()) return;
  runtime.setScan("");
  runtime.outstanding.current += 1;
  runtime.setResolving(true);
  const { quantity, transfer, scope } = runtime;
  queue.push({ code: text, quantity, revision: transfer.revision, context: scope.context });
}
function scannerActions(runtime: Runtime, queue: ScanQueue<Pending>) {
  return {
    setScan: (value: string) => {
      runtime.setScan(value);
      clearSelection(runtime);
    },
    add: (code = runtime.scan) => {
      enqueue(runtime, queue, code);
    },
    choose: (lineId: string) => {
      const input = runtime.pending.current;
      if (
        input &&
        isCurrentSelection(runtime) &&
        runtime.matches.some((match) => match.line_id === lineId)
      )
        record(runtime, { ...input, lineId });
    },
    changeQuantity: (event: ChangeEvent<HTMLInputElement>) => {
      runtime.setQuantity(event.target.value);
      clearSelection(runtime);
      runtime.setNotice("ready");
    },
    cancelChoice: () => {
      clearSelection(runtime);
      runtime.scanner.current?.focus();
    },
  };
}
/** Labels resolve inside the current manifest; scope/revision changes reject late answers. */
export function useReceptionScanner(
  scope: TransferScope,
  transfer: Transfer,
  reception: Reception,
) {
  const runtime = useScannerRuntime(scope, transfer, reception);
  const latestRuntime = useRef(runtime);
  latestRuntime.current = runtime;
  const [queue] = useState(() =>
    createScanQueue<Pending>(
      (input, signal) => resolve(latestRuntime.current, input, signal),
      () => undefined,
    ),
  );
  useEffect(
    () => () => {
      queue.clear();
      releaseGate(latestRuntime.current);
    },
    [queue],
  );
  return {
    ...runtime,
    ...scannerActions(runtime, queue),
    matches: isCurrentSelection(runtime) ? runtime.matches : [],
  };
}
