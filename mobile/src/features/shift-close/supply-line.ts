import type { ReconcileDraft } from "./domain.ts";

export type Shrinkage = NonNullable<ReconcileDraft["shrinkage"]>[number];

/** One receipt line of one supply: what the courier reconciles at the end of the shift. */
export interface SupplyLineRef {
  readonly supply: ReconcileDraft;
  readonly lineId: string;
  readonly sourceId: string;
}

/** Every line of every unvoided receipt; empty until the phone can reconcile. */
export function supplyLines(
  supplies: readonly ReconcileDraft[],
  canReconcile: boolean | undefined,
): readonly SupplyLineRef[] {
  if (!canReconcile) return [];
  return supplies.flatMap((supply) =>
    supply.source.receipts
      .filter((receipt) => !receipt.voided)
      .flatMap((receipt) =>
        receipt.lines.map((line) => ({
          supply,
          lineId: line.id,
          sourceId: receipt.source_event_id,
        })),
      ),
  );
}

export function returnedOf({ supply, lineId }: SupplyLineRef): string {
  return supply.returns.find((line) => line.receiptLineId === lineId)?.returned ?? "";
}

export function lostOf({ supply, lineId, sourceId }: SupplyLineRef): Shrinkage {
  return (
    supply.shrinkage?.find((line) => line.receiptLineId === lineId) ?? {
      receiptLineId: lineId,
      receiptSourceEventId: sourceId,
      quantity: "",
      reasonCode: "",
      reason: "",
    }
  );
}

export function withReturned(ref: SupplyLineRef, value: string): ReconcileDraft {
  const { supply, lineId, sourceId } = ref;
  return {
    ...supply,
    returns: [
      ...supply.returns.filter((line) => line.receiptLineId !== lineId),
      { receiptLineId: lineId, receiptSourceEventId: sourceId, returned: value },
    ],
  };
}

export function withLost(ref: SupplyLineRef, patch: Partial<Shrinkage>): ReconcileDraft {
  const { supply, lineId } = ref;
  return {
    ...supply,
    shrinkage: [
      ...(supply.shrinkage ?? []).filter((line) => line.receiptLineId !== lineId),
      { ...lostOf(ref), ...patch },
    ],
  };
}

export function hasLoss(lost: Shrinkage): boolean {
  return lost.quantity !== "" && Number(lost.quantity) !== 0;
}
