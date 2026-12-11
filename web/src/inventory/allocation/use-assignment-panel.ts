import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Schemas } from "@wolbachia/api-client";
import {
  ASSIGNMENTS_ROUTE,
  assignmentFrameOptions,
  assignmentOptions,
  lotDirectoryOptions,
  originOptions,
  suggestionOptions,
} from "./allocation-query";
import type { AllocationScope, Reconciliation } from "./allocation-query";
import type { IntentResult } from "./allocation-intent";
import type { AssignmentDraft } from "./use-assignment-draft";
import { signatureState } from "./reconciliation-equation";
import { useAllocationCommand } from "./use-allocation-command";
import { useAssignmentDraft } from "./use-assignment-draft";
import { useAssignmentRevision } from "./use-assignment-revision";
import { useSignatureMode } from "./use-signature-mode";
import { releaseDraft } from "./assignment-release-draft";

type Assignment = Schemas["SupplyAssignmentRead"];
export type DeliveryStatus = "planned" | "released" | "cancelled" | "received";

/** Only real state: unassigned, sent in this session, or the signed-receipt credit of the frame. */
function signatureOf(
  saved: Assignment | null,
  result: IntentResult | undefined,
  frame: Reconciliation | null | undefined,
) {
  if (saved === null) return "unassigned" as const;
  const recorded = saved.lifecycle?.signature?.state;
  if (recorded === "signed") return "verified" as const;
  if (recorded === "pending_phone") return "pending" as const;
  if (frame?.frame) return signatureState(frame.frame.lines);
  return result?.kind === "release" ? ("sent" as const) : ("unknown" as const);
}

/** The state of a saved delivery as the server reports it; an older server means "planned". */
export function statusOf(saved: Assignment | null): DeliveryStatus | null {
  if (saved === null) return null;
  return saved.lifecycle?.status ?? "planned";
}

function useAssignmentData(scope: AllocationScope, courierId: string, date: string) {
  const suggestion = useQuery(suggestionOptions(scope, date, courierId));
  const assignment = useQuery(assignmentOptions(scope, date, courierId));
  const lots = useQuery(lotDirectoryOptions(scope, ASSIGNMENTS_ROUTE));
  const origins = useQuery(originOptions(scope, ASSIGNMENTS_ROUTE));
  const saved = assignment.data ?? null;
  const frame = useQuery(assignmentFrameOptions(scope, saved?.id ?? ""));
  return { suggestion, lots, origins, saved, frame };
}

interface DeliveryState {
  saved: Assignment | null;
  draft: AssignmentDraft;
  command: ReturnType<typeof useAllocationCommand>;
  revision: ReturnType<typeof useAssignmentRevision>;
  signature: Blob | null;
}

function useDeliveryCommands({ saved, draft, command, revision, signature }: DeliveryState) {
  const create = () => {
    if (revision.hasConflict) return;
    const next = revision.accepted ? draft.revision(revision.accepted) : draft.draft();
    if (next) void command.send(next);
  };
  /** `withSignature` false leaves the delivery waiting for the courier's phone. */
  const release = (withSignature = true) => {
    if (!saved || revision.hasConflict) return;
    void command.send(releaseDraft(saved, withSignature ? signature : null));
  };
  return { create, release };
}

export function useAssignmentPanel(scope: AllocationScope, courierId: string, date: string) {
  const data = useAssignmentData(scope, courierId, date);
  const { saved, frame, lots } = data;
  const status = statusOf(saved);
  const draft = useAssignmentDraft(scope, { courierId, date });
  const command = useAllocationCommand(scope);
  const [signature, setSignature] = useState<Blob | null>(null);
  const revision = useAssignmentRevision({ saved, lots: lots.data, draft, result: command.result });
  const commands = useDeliveryCommands({ saved, draft, command, revision, signature });
  return {
    ...data,
    ...commands,
    draft,
    command,
    status,
    isEditable: status === null || status === "planned" || status === "cancelled",
    mode: useSignatureMode(),
    revision,
    signature: signatureOf(saved, command.result, frame.data),
    signatureBlob: signature,
    setSignatureBlob: setSignature,
  };
}
export type AssignmentPanelState = ReturnType<typeof useAssignmentPanel>;
