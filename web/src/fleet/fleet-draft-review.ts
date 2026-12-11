import { reportSessionError } from "../session/session-events";
import { fleetRecordOptions } from "./fleet-query";
import type { MotorcycleDetail } from "./fleet-query";
import { fleetHistoryOptions } from "./fleet-history-query";
import { start } from "./fleet-draft-context";
import type { Call, Context } from "./fleet-draft-context";

async function currentFault(context: Context, call: Call, record: MotorcycleDetail) {
  if (!call.draft.fault) return true;
  if (!call.draft.sourceState) return false;
  const page = await context.cache.query({
    ...fleetHistoryOptions(
      context.scope,
      { motorcycle: record.id, tab: "incidents" },
      call.draft.sourceState,
    ),
    staleTime: 0,
    retry: false,
  });
  return (
    call.isCurrent() &&
    page.results.some(
      (row) => "is_cleared" in row && row.id === call.draft.fault?.id && !row.is_cleared,
    )
  );
}
function reviewedRecord(call: Call, record: MotorcycleDetail | null) {
  return (
    call.isCurrent() &&
    record !== null &&
    record.id === call.draft.motorcycle &&
    record.center === call.draft.center
  );
}
function retainUnknown(context: Context, call: Call, record: MotorcycleDetail) {
  if (call.draft.failure !== "uncertain") return false;
  context.store.patch(call.draft.intent, (previous) => ({
    ...previous,
    readback: { context: context.scope.context, revision: record.revision },
  }));
  return true;
}
export async function review(context: Context) {
  const call = start(context, "review");
  if (!call) return;
  try {
    const record = await context.cache.query({
      ...fleetRecordOptions(context.scope, context.scope.code),
      staleTime: 0,
      retry: false,
    });
    if (!record || !reviewedRecord(call, record)) return;
    if (retainUnknown(context, call, record) || record.voided_at) return;
    if (!(await currentFault(context, call, record))) return;
    if (call.isCurrent())
      context.store.write({
        ...call.draft,
        intent: context.store.nextIntent(),
        revision: record.revision,
        phase: "idle",
        failure: undefined,
      });
  } catch (error) {
    if (call.isCurrent()) reportSessionError(error, context.cache);
  } finally {
    context.store.patch(call.draft.intent, (previous) => ({ ...previous, phase: "idle" }));
  }
}
