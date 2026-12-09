import type { MessageKey } from "@wolbachia/i18n";
import { useOnlineStatus } from "../../shell/use-online-status";
import { hasUnknownWithoutNote } from "./transfer-reception";
import type { Transfer } from "./transfer-query";
import type { useTransferReception } from "./use-transfer-reception";

type Model = ReturnType<typeof useTransferReception>;
/** The first thing still missing before the receipt can be confirmed, as the key that says it. */
function missingStep(model: Model): MessageKey | null {
  if (!model.draft.signature) return "transfers.write.receiveNeedsSignature";
  if (!model.missing.every((line) => line.evidence_ids.length > 0))
    return "transfers.receive.needsPhotos";
  if (hasUnknownWithoutNote(model.draft)) return "transfers.receive.needsNotes";
  if (model.conditions.isLoading) return "transfers.conditions.loading";
  if (!model.conditions.isComplete) return "transfers.receive.needsReadings";
  return null;
}
/** Quantities and signatures wait for a committed response; offline and terminal states cannot submit. */
export function useReceptionControls(transfer: Transfer, model: Model) {
  const isOnline = useOnlineStatus();
  const isHeld = model.write.isFrozen || model.write.isBusy;
  const isLocked = isHeld || model.isResolving;
  const step = missingStep(model);
  const isUnavailable =
    !isOnline || transfer.state !== "dispatched" || transfer.lifecycle !== "active";
  const isScanBlocked = isLocked || isUnavailable;
  return {
    isLocked,
    isScanBlocked,
    /** The scan input itself stays usable while earlier labels resolve (they queue). */
    isScanInputBlocked: isHeld || isUnavailable,
    missingStep: step,
    canReceive: step === null && !isScanBlocked && model.matches.length === 0,
  };
}
