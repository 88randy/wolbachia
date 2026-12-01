import { useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import type { Schemas } from "@wolbachia/api-client";
import { invalidateOrgScoped } from "../../session/org-scoped-query";
import { submitVoid } from "../../void";
import type { VoidChoice } from "../../void";
import type { AllocationScope, WriteOff } from "./allocation-query";
type Body = Schemas["VoidWriteOffRequest"];
interface Runtime {
  scope: AllocationScope;
  row: WriteOff;
  cache: QueryClient;
  frozen: { current: Body | null };
}
function executeVoid(run: Runtime, body: Body, guard: ReturnType<AllocationScope["beginWrite"]>) {
  return submitVoid(
    run.cache,
    () =>
      run.scope.client.POST("/api/v1/write-offs/{id}/void/", {
        params: { path: { id: run.row.id }, query: { kind: run.row.kind } },
        body,
        signal: guard.signal,
      }),
    () => guard.isStale() || !run.scope.isCurrentRead(),
  );
}
async function send(run: Runtime, choice: VoidChoice) {
  const guard = run.scope.beginWrite();
  if (guard.isStale()) return { ok: false as const, isStale: true as const };
  const body = (run.frozen.current ??= {
    command_id: crypto.randomUUID(),
    reason_code: choice.reasonCode,
    reason: choice.reason,
  });
  const result = await executeVoid(run, body, guard);
  if (result.ok) await invalidateOrgScoped(run.cache, "allocation");
  else if (!("isStale" in result) && result.failure.kind !== "service") run.frozen.current = null;
  return result;
}
/** Retrying an uncertain void preserves the exact original command and reason. */
export function useWriteOffVoid(scope: AllocationScope, row: WriteOff) {
  const cache = useQueryClient();
  const frozen = useRef<Body | null>(null);
  return (choice: VoidChoice) => send({ scope, row, cache, frozen }, choice);
}
