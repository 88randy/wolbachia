import type { Schemas } from "@wolbachia/api-client";
import type { IntentDraft } from "./allocation-intent";

/** Hands the delivery out; without a signature it waits for the courier's phone. */
export function releaseDraft(
  saved: Schemas["SupplyAssignmentRead"],
  signature: Blob | null,
): IntentDraft {
  const clientId = crypto.randomUUID();
  return {
    target: { kind: "release", assignmentId: saved.id },
    body: {
      kind: "assignment_release",
      command_id: crypto.randomUUID(),
      assignment_id: saved.id,
      expected_revision: saved.revision,
      evidence: signature ? [{ role: "signature" as const, upload_id: clientId }] : [],
    },
    ...(signature
      ? {
          attachment: {
            file: new File([signature], "signature.png", { type: "image/png" }),
            clientId,
          },
        }
      : {}),
  };
}
