import { useState } from "react";
import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { quantityUnits } from "../transfers/transfer-quantities";
import type { AllocationScope, Reconciliation } from "./allocation-query";
import { useAllocationCommand } from "./use-allocation-command";

export type PendingReturn = Schemas["PendingReturn"];

/** A positive quantity, at most what is still declared and not yet accepted. */
export function returnQuantityBlocker(quantity: string, remaining: string): MessageKey | null {
  const units = quantityUnits(quantity.trim());
  const limit = quantityUnits(remaining);
  if (units === null || units === 0n) return "allocation.return.blockerQuantity";
  if (limit !== null && units > limit) return "allocation.return.blockerTooMuch";
  return null;
}

/**
 * Accepting a courier return puts the material back in the declared location
 * (`POST /reconciliations/{id}/returns/accept/`). It needs the handover signature and the
 * revision the user saw; a conflict (already accepted, voided, changed) refreshes the reads.
 */
export function useReturnAccept(
  scope: AllocationScope,
  reconciliation: Reconciliation,
  item: PendingReturn,
) {
  const command = useAllocationCommand(scope);
  const [quantity, setQuantity] = useState(item.remaining);
  const [signature, setSignature] = useState<Blob | null>(null);
  const blocker =
    returnQuantityBlocker(quantity, item.remaining) ??
    (signature === null ? ("allocation.return.blockerSignature" as const) : null);
  const submit = () => {
    if (blocker !== null || signature === null) return;
    const clientId = crypto.randomUUID();
    void command.send({
      target: { kind: "return_accept", reconciliationId: reconciliation.id },
      body: {
        kind: "return_accept",
        command_id: crypto.randomUUID(),
        declaration_id: item.declaration_id,
        quantity: quantity.trim(),
        expected_revision: reconciliation.revision,
        evidence: [{ role: "signature", upload_id: clientId }],
      },
      attachment: {
        file: new File([signature], "signature.png", { type: "image/png" }),
        clientId,
      },
    });
  };
  return { command, quantity, setQuantity, setSignature, blocker, submit };
}
