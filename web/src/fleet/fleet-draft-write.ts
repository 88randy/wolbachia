import { ApiError } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import { reportSessionError } from "../session/session-events";
import { invalidateFleet } from "./fleet-query";
import {
  sendFleetCommand,
  serviceBody,
  clearanceReason,
  operationFailure,
  serviceErrors,
  FleetRateLimit,
} from "./fleet-operation";
import type { FleetCommand } from "./fleet-operation";
import type { FleetDraft } from "./fleet-drafts";
import { start } from "./fleet-draft-context";
import type { Call, Context } from "./fleet-draft-context";

function commandOf(context: Context, draft: FleetDraft): FleetCommand {
  if (draft.kind === "service")
    return { kind: "service", motorcycle: draft.motorcycle, body: serviceBody(draft.values) };
  const ids = draft.files.map((file) => (file.verifiedAt ? file.uploadId : undefined));
  if (
    !draft.fault ||
    !ids.length ||
    ids.some((id) => !id) ||
    draft.revision !== context.record.data?.revision
  )
    throw new Error("Unreviewed fleet evidence");
  return {
    kind: "clear",
    motorcycle: draft.motorcycle,
    body: {
      fault_id: draft.fault.id,
      expected_revision: draft.revision,
      evidence_ids: ids.filter((id): id is string => !!id),
      reason: clearanceReason(draft.values["reason"] ?? "", context.limits),
    },
  };
}
function captureCommand(context: Context, draft: FleetDraft) {
  try {
    return structuredClone(commandOf(context, draft));
  } catch {
    context.store.patch(draft.intent, (previous) => ({
      ...previous,
      failure: "invalid",
      invalidFields: draft.kind === "service" ? serviceErrors(draft.values) : { reason: true },
    }));
  }
}
function fieldsFrom(error: unknown) {
  if (!(error instanceof ApiError) || error.status !== 400 || !error.envelope?.fields) return {};
  return {
    invalidFields: Object.fromEntries(
      Object.keys(error.envelope.fields).map((field) => [field, true]),
    ),
  };
}
async function failedWrite(context: Context, call: Call, error: unknown) {
  if (!call.isCurrent()) return;
  const failure = operationFailure(error);
  if (failure === "denied") {
    context.store.write(undefined);
    context.setDenied();
  } else
    context.store.patch(call.draft.intent, (previous) => ({
      ...previous,
      failure,
      retryAt: error instanceof FleetRateLimit ? error.retryAt : (previous.retryAt ?? 0),
      ...fieldsFrom(error),
    }));
  reportSessionError(error, context.cache);
  if (failure === "conflict") await invalidateFleet(context.cache);
}
function assertWriteTarget(
  command: FleetCommand,
  saved: Schemas["Motorcycle"] | Schemas["ServiceRecord"],
) {
  const target =
    command.kind === "clear" ? saved.id : "motorcycle" in saved ? saved.motorcycle : undefined;
  if (target !== command.motorcycle) throw new Error("Unproved fleet write target");
}
export async function submit(context: Context) {
  const draft = context.store.read();
  if (!draft || draft.failure === "conflict" || draft.failure === "uncertain") return;
  const command = captureCommand(context, draft);
  if (!command) return;
  const call = start(context, "write");
  if (!call) return;
  context.store.patch(draft.intent, (previous) => ({ ...previous, command, failure: "uncertain" }));
  try {
    const saved = await sendFleetCommand(context.scope.client, command, call.guard.signal);
    if (!call.isCurrent()) return;
    assertWriteTarget(command, saved);
    await invalidateFleet(context.cache);
    if (call.isCurrent()) {
      context.store.write(undefined);
      context.setSaved(true);
    }
  } catch (error) {
    await failedWrite(context, call, error);
  } finally {
    context.store.patch(draft.intent, (previous) => ({ ...previous, phase: "idle" }));
  }
}
