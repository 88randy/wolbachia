import { CancelledError } from "@tanstack/react-query";
import { reportSessionError } from "../session/session-events";
import { operationFailure, FleetRateLimit } from "./fleet-operation";
import { uploadFleetEvidence } from "./fleet-evidence";
import type { FleetEvidence } from "./fleet-evidence";
import { start } from "./fleet-draft-context";
import type { Call, Context } from "./fleet-draft-context";

export async function uploadFiles(context: Context) {
  if (context.store.read()?.kind !== "clear" || context.store.read()?.evidenceInvalid) return;
  const call = start(context, "upload");
  if (!call || call.draft.kind !== "clear" || !call.draft.fault) return;
  try {
    for (const evidence of call.draft.files) await uploadOne(context, call, evidence);
  } catch (error) {
    failedUpload(context, call, error);
  } finally {
    context.store.patch(call.draft.intent, (previous) => ({ ...previous, phase: "idle" }));
  }
}
async function uploadOne(context: Context, call: Call, evidence: FleetEvidence) {
  const fault = call.draft.fault?.id;
  if (!fault) return;
  const update = (receipt: { uploadId: string; verifiedAt?: string }) => {
    context.store.patch(call.draft.intent, (previous) => ({
      ...previous,
      files: previous.files.map((file) =>
        file.clientId === evidence.clientId ? { ...file, ...receipt } : file,
      ),
    }));
  };
  const receipt = await uploadFleetEvidence({
    scope: context.scope,
    evidence,
    fault,
    signal: call.guard.signal,
    requireCurrent: () => {
      if (!call.isCurrent()) throw new CancelledError();
    },
    onAuthorized: (id) => {
      update({ uploadId: id });
    },
  });
  if (call.isCurrent()) update(receipt);
}
function failedUpload(context: Context, call: Call, error: unknown) {
  if (!call.isCurrent()) return;
  if (operationFailure(error) === "denied") {
    context.store.write(undefined);
    context.setDenied();
  } else
    context.store.patch(call.draft.intent, (previous) => ({
      ...previous,
      evidenceFailed: true,
      retryAt: error instanceof FleetRateLimit ? error.retryAt : (previous.retryAt ?? 0),
    }));
  reportSessionError(error, context.cache);
}
