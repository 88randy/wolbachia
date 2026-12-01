import { useRef, useState } from "react";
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
  const busy = useRef(false);
  const latest = useRef(transfer.revision);
  latest.current = transfer.revision;
  const cache = useQueryClient();
  return { scope, transfer, reception, ...input, ...resolution, pending, busy, latest, cache };
}
type Runtime = ReturnType<typeof useScannerRuntime>;
function clearSelection(runtime: Runtime) {
  runtime.setMatches([]);
  runtime.pending.current = undefined;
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
function acceptResolution(runtime: Runtime, result: Schemas["TransferCodeResolution"]) {
  const input = runtime.pending.current;
  if (!input || result.revision !== input.revision || !isCurrentSelection(runtime)) return;
  if (result.status === "ambiguous") {
    runtime.setMatches(result.matches);
    runtime.setNotice("ambiguous");
    return;
  }
  const lineId = result.status === "expected" ? result.matches[0]?.line_id : undefined;
  record(runtime, { code: input.code, quantity: input.quantity, ...(lineId ? { lineId } : {}) });
}
async function queryResolution(runtime: Runtime, guard: ReturnType<TransferScope["beginWrite"]>) {
  const { scope, transfer } = runtime;
  const input = runtime.pending.current;
  if (!input) return;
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
    return;
  acceptResolution(runtime, result);
}
function publishFailure(runtime: Runtime, error: unknown) {
  runtime.setFailure(inventoryFailure(error));
  reportSessionError(error, runtime.cache);
  if (error instanceof ApiError && error.status === 409)
    void invalidateOrgScoped(runtime.cache, "transfers");
}
async function resolve(runtime: Runtime, code: string) {
  const { scope, transfer } = runtime;
  const guard = scope.beginWrite();
  if (runtime.busy.current || guard.isStale() || !scope.isCurrentRead() || !code.trim()) return;
  runtime.busy.current = true;
  runtime.setResolving(true);
  runtime.setFailure(undefined);
  runtime.setMatches([]);
  runtime.pending.current = {
    code: code.trim(),
    quantity: runtime.quantity,
    revision: transfer.revision,
    context: scope.context,
  };
  runtime.setScan("");
  try {
    await queryResolution(runtime, guard);
  } catch (error) {
    if (!guard.isStale() && scope.isCurrentRead()) publishFailure(runtime, error);
  } finally {
    runtime.busy.current = false;
    if (!guard.isStale() && scope.isCurrentRead()) runtime.setResolving(false);
  }
}
function scannerActions(runtime: Runtime) {
  return {
    setScan: (value: string) => {
      if (runtime.busy.current) return;
      runtime.setScan(value);
      clearSelection(runtime);
    },
    add: (code = runtime.scan) => void resolve(runtime, code),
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
      if (runtime.busy.current) return;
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
  return {
    ...runtime,
    ...scannerActions(runtime),
    matches: isCurrentSelection(runtime) ? runtime.matches : [],
  };
}
