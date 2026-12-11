import type { useQueryClient } from "@tanstack/react-query";
import type { useVoidLimits } from "../void";
import { canFleetAction } from "./use-fleet-scope";
import type { FleetRecordScope } from "./use-fleet-scope";
import type { MotorcycleDetail } from "./fleet-query";
import type { useFleetDraft } from "./fleet-drafts";
import type { FleetDraft } from "./fleet-drafts";

export interface RecordState {
  data: MotorcycleDetail | null | undefined;
  error: unknown;
  isFetching: boolean;
  isPlaceholderData: boolean;
}
const required = {
  service: ["motorcycle.manage"],
  clear: ["motorcycle.service_clear", "field.upload"],
};
export function permitted(scope: FleetRecordScope, draft: FleetDraft) {
  return required[draft.kind].every((permission) =>
    canFleetAction(scope, draft.center, permission),
  );
}
export type Context = {
  scope: FleetRecordScope;
  store: ReturnType<typeof useFleetDraft>;
  cache: ReturnType<typeof useQueryClient>;
  limits: ReturnType<typeof useVoidLimits>;
  record: RecordState;
  setSaved: (value: boolean) => void;
  setDenied: () => void;
};
export function ready(context: Context) {
  const record = context.record.data;
  return context.scope.identity.isSettled &&
    context.scope.isCurrent() &&
    !context.record.isFetching &&
    !context.record.isPlaceholderData &&
    context.record.error === null &&
    record &&
    !record.voided_at
    ? record
    : undefined;
}
export function start(context: Context, phase: FleetDraft["phase"]) {
  const draft = context.store.read();
  const target = phase === "review" ? context.record.data : ready(context);
  if (
    !draft ||
    draft.phase !== "idle" ||
    target?.id !== draft.motorcycle ||
    (draft.retryAt ?? 0) > Date.now() ||
    !permitted(context.scope, draft)
  )
    return;
  const guard = context.scope.begin();
  const isCurrent = () =>
    !guard.isStale() && context.scope.isCurrent() && context.store.read()?.intent === draft.intent;
  if (!isCurrent()) return;
  context.store.patch(draft.intent, (previous) => ({ ...previous, phase }));
  return { draft, guard, isCurrent };
}
export type Call = NonNullable<ReturnType<typeof start>>;
