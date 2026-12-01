import { useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { unwrap, ApiError } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { invalidateOrgScoped } from "../../../session/org-scoped-query";
import { reportSessionError } from "../../../session/session-events";
import { inventoryFailure } from "../../inventory-failure";
import type { InventoryFailure } from "../../inventory-failure";
import type { TransferScope } from "../transfer-query";
import { prepareBody } from "./transfer-draft";
import type { StockChoice, TransferDraft } from "./transfer-draft";
import type { PreparationMemory } from "./preparation-memory";

interface Preparation {
  draft: TransferDraft;
  choices: ReadonlyMap<string, StockChoice>;
  blockers: MessageKey[];
}
function useRuntime(scope: TransferScope, memory: PreparationMemory) {
  const folio = useRef(memory.folio);
  const attempt = useRef(memory.attempt);
  const busy = useRef(false);
  const [isBusy, setBusy] = useState(false);
  const [failure, setFailure] = useState<InventoryFailure>();
  const cache = useQueryClient();
  const navigate = useNavigate();
  return {
    scope,
    memory,
    folio,
    attempt,
    busy,
    isBusy,
    setBusy,
    failure,
    setFailure,
    cache,
    navigate,
  };
}
type Runtime = ReturnType<typeof useRuntime>;
async function postPreparation(runtime: Runtime, guard: ReturnType<TransferScope["beginWrite"]>) {
  const { scope } = runtime;
  const body = runtime.attempt.current;
  if (!body) return;
  unwrap(await scope.client.POST("/api/v1/transfers/", { body, signal: guard.signal }));
  if (guard.isStale() || !scope.isCurrentRead()) return;
  delete runtime.memory.attempt;
  runtime.memory.isCommitted = true;
  void invalidateOrgScoped(runtime.cache, "transfers");
  void runtime.navigate({
    to: "/inventory/transfers/$code",
    params: { code: runtime.folio.current },
  });
}
function publishFailure(runtime: Runtime, error: unknown) {
  runtime.setFailure(inventoryFailure(error));
  if (error instanceof ApiError && [400, 409].includes(error.status)) {
    runtime.attempt.current = undefined;
    delete runtime.memory.attempt;
    void invalidateOrgScoped(runtime.cache, "transfers");
  }
  reportSessionError(error, runtime.cache);
}
function canSubmit(
  runtime: Runtime,
  guard: ReturnType<TransferScope["beginWrite"]>,
  preparation: Preparation,
) {
  const isCurrent = !runtime.busy.current && !guard.isStale() && runtime.scope.isCurrentRead();
  return isCurrent && (runtime.attempt.current !== undefined || preparation.blockers.length === 0);
}
async function submit(runtime: Runtime, preparation: Preparation) {
  const { scope } = runtime;
  const guard = scope.beginWrite();
  if (!canSubmit(runtime, guard, preparation)) return;
  runtime.attempt.current ??= structuredClone(
    prepareBody(runtime.folio.current, preparation.draft, preparation.choices),
  );
  runtime.memory.attempt = runtime.attempt.current;
  runtime.busy.current = true;
  runtime.setBusy(true);
  runtime.setFailure(undefined);
  try {
    await postPreparation(runtime, guard);
  } catch (error) {
    if (guard.isStale() || !scope.isCurrentRead()) return;
    publishFailure(runtime, error);
  } finally {
    runtime.busy.current = false;
    if (!guard.isStale() && scope.isCurrentRead()) runtime.setBusy(false);
  }
}
/** Preserve the original preparation body across an uncertain response; retry is always explicit. */
export function usePrepareTransfer(
  scope: TransferScope,
  preparation: Preparation,
  memory: PreparationMemory,
) {
  const runtime = useRuntime(scope, memory);
  return {
    isBusy: runtime.isBusy,
    isFrozen: runtime.attempt.current !== undefined,
    failure: runtime.failure,
    submit: () => submit(runtime, preparation),
    retire: () => {
      runtime.attempt.current = undefined;
      delete memory.attempt;
    },
  };
}
