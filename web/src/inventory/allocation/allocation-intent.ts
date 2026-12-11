import { unwrap } from "@wolbachia/api-client";
import type { ApiClient, Schemas } from "@wolbachia/api-client";
import { uploadTransferEvidence } from "../transfers/transfer-evidence";

export type PrepareBody = Schemas["PrepareInventoryIntentRequest"];
export type IntentTarget =
  | { kind: "justify"; reconciliationId: string }
  | { kind: "return_accept"; reconciliationId: string }
  | { kind: "write_off" }
  | { kind: "release"; assignmentId: string }
  | { kind: "cancel"; assignmentId: string };
export interface PreparedDraft {
  body: PrepareBody;
  target: IntentTarget;
  intentId?: string;
  /** Evidence the intent declared (by its `clientId`); uploaded bound to the intent before running it. */
  attachment?: { file: File; clientId: string };
}
export interface AssignDraft {
  body: Schemas["CreateAssignmentRequest"];
  target: { kind: "assign" };
}
/** Correct the lines of a plan that is not released yet (a new revision; nothing is overwritten). */
export interface ReviseDraft {
  body: Schemas["PatchedReviseAssignmentRequest"];
  target: { kind: "revise"; assignmentId: string };
}
/** The frozen command: only an explicit retry resends it, with the same command and intent ids. */
export type IntentDraft = PreparedDraft | AssignDraft | ReviseDraft;
export type IntentResult =
  | { kind: "assign"; assignment: Schemas["SupplyAssignmentRead"] }
  | { kind: "revise"; assignment: Schemas["SupplyAssignmentRead"] }
  | { kind: "cancel" }
  | { kind: "justify"; justification: Schemas["SupplyJustification"] }
  | { kind: "return_accept"; acceptance: Schemas["SupplyReturnAcceptance"] }
  | { kind: "write_off"; writeOff: Schemas["WriteOffRead"] }
  | { kind: "release"; release: Schemas["ReleaseOutcome"] };
export interface IntentCall {
  client: ApiClient;
  signal: AbortSignal;
}
interface Execution {
  call: IntentCall;
  target: IntentTarget;
  intentId: string;
}

function isAssign(draft: IntentDraft): draft is AssignDraft {
  return draft.target.kind === "assign";
}
function isRevise(draft: IntentDraft): draft is ReviseDraft {
  return draft.target.kind === "revise";
}

async function executeCancel(run: Execution, assignmentId: string): Promise<IntentResult> {
  unwrap(
    await run.call.client.POST("/api/v1/courier-assignments/{id}/release-cancellations/", {
      params: { path: { id: assignmentId } },
      body: { intent_id: run.intentId },
      signal: run.call.signal,
    }),
  );
  return { kind: "cancel" };
}

async function executeJustify(run: Execution, reconciliationId: string): Promise<IntentResult> {
  const answer = unwrap(
    await run.call.client.POST("/api/v1/reconciliations/{id}/justify/", {
      params: { path: { id: reconciliationId } },
      body: { intent_id: run.intentId },
      signal: run.call.signal,
    }),
  );
  return { kind: "justify", justification: answer.justification };
}

async function executeReturn(run: Execution, reconciliationId: string): Promise<IntentResult> {
  const answer = unwrap(
    await run.call.client.POST("/api/v1/reconciliations/{id}/returns/accept/", {
      params: { path: { id: reconciliationId } },
      body: { intent_id: run.intentId },
      signal: run.call.signal,
    }),
  );
  return { kind: "return_accept", acceptance: answer.acceptance };
}

async function executeRelease(run: Execution, assignmentId: string): Promise<IntentResult> {
  const release = unwrap(
    await run.call.client.POST("/api/v1/courier-assignments/{id}/release/", {
      params: { path: { id: assignmentId } },
      body: { intent_id: run.intentId },
      signal: run.call.signal,
    }),
  );
  return { kind: "release", release };
}

async function execute(run: Execution): Promise<IntentResult> {
  const target = run.target;
  if (target.kind === "justify") return executeJustify(run, target.reconciliationId);
  if (target.kind === "return_accept") return executeReturn(run, target.reconciliationId);
  if (target.kind === "release") return executeRelease(run, target.assignmentId);
  if (target.kind === "cancel") return executeCancel(run, target.assignmentId);
  const answer = unwrap(
    await run.call.client.POST("/api/v1/write-offs/", {
      body: { intent_id: run.intentId },
      signal: run.call.signal,
    }),
  );
  return { kind: "write_off", writeOff: answer.write_off };
}

async function prepare(call: IntentCall, draft: PreparedDraft) {
  const prepared = unwrap(
    await call.client.POST("/api/v1/inventory-intents/", { body: draft.body, signal: call.signal }),
  );
  return prepared.intent.id;
}

/** Assign and revise write straight to the assignment: no intent to prepare. */
async function runDirect(
  call: IntentCall,
  draft: AssignDraft | ReviseDraft,
): Promise<IntentResult> {
  if (isAssign(draft)) {
    const body = draft.body;
    const answer = unwrap(
      await call.client.POST("/api/v1/courier-assignments/", { body, signal: call.signal }),
    );
    return { kind: "assign", assignment: answer.assignment };
  }
  const answer = unwrap(
    await call.client.PATCH("/api/v1/courier-assignments/{id}/", {
      params: { path: { id: draft.target.assignmentId } },
      body: draft.body,
      signal: call.signal,
    }),
  );
  return { kind: "revise", assignment: answer.assignment };
}

/** Two idempotent steps: prepare the declared evidence, then execute the prepared intent. */
export async function runIntent(
  call: IntentCall,
  draft: IntentDraft,
  remember: (draft: PreparedDraft, intentId: string) => void,
): Promise<IntentResult> {
  if (isAssign(draft) || isRevise(draft)) return runDirect(call, draft);
  const intentId = draft.intentId ?? (await prepare(call, draft));
  remember(draft, intentId);
  if (draft.attachment)
    await uploadTransferEvidence({
      client: call.client,
      evidence: draft.attachment,
      signal: call.signal,
      requireCurrent: () => undefined,
      onAuthorized: () => undefined,
      context: { kind: "inventory_intent", id: intentId },
    });
  return execute({ call, target: draft.target, intentId });
}
