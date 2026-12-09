import { useOrganizationTimeZone } from "../../format/use-time-zone";
import { useCan } from "../../session/use-can";
import { receiptReadings } from "./reception-conditions";
import type { ReceptionDraft } from "./transfer-reception";
import type { Transfer, TransferScope } from "./transfer-query";
import { useReceptionLots } from "./use-reception-lots";

/** The lots that need readings, who may record them, and the request rows once they are complete. */
export function useReceptionConditions(
  scope: TransferScope,
  transfer: Transfer,
  draft: ReceptionDraft,
) {
  const { lots, isLoading } = useReceptionLots(scope, transfer);
  const timeZone = useOrganizationTimeZone();
  const canRecord = useCan()("condition.create");
  const readings = receiptReadings(draft, lots, timeZone);
  return {
    lots,
    isLoading,
    canRecord,
    /** Without permission the server decides: the form then sends no readings. */
    isComplete: !canRecord || readings !== null,
    readings: readings ?? [],
  };
}
