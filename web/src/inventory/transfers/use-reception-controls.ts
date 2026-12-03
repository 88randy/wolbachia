import { useOnlineStatus } from "../../shell/use-online-status";
import type { Transfer } from "./transfer-query";
import type { useTransferReception } from "./use-transfer-reception";
/** Quantities and signatures wait for a committed response; offline and terminal states cannot submit. */
export function useReceptionControls(
  transfer: Transfer,
  model: ReturnType<typeof useTransferReception>,
) {
  const isOnline = useOnlineStatus();
  const isHeld = model.write.isFrozen || model.write.isBusy;
  const isLocked = isHeld || model.isResolving;
  const hasEvidence =
    Boolean(model.draft.signature) && model.missing.every((line) => line.evidence_ids.length > 0);
  const isUnavailable =
    !isOnline || transfer.state !== "dispatched" || transfer.lifecycle !== "active";
  const isScanBlocked = isLocked || isUnavailable;
  return {
    isLocked,
    isScanBlocked,
    /** The scan input itself stays usable while earlier labels resolve (they queue). */
    isScanInputBlocked: isHeld || isUnavailable,
    canReceive: hasEvidence && !isScanBlocked && model.matches.length === 0,
  };
}
