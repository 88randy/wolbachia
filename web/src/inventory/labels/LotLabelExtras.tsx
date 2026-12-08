import type { Schemas } from "@wolbachia/api-client";
import { LabelConfirmScan } from "./LabelConfirmScan";
import { LotPrintHistory } from "./LotPrintHistory";
import { useLabelConfirm } from "./use-label-confirm";

/**
 * Under the W19 print panel for lots: the print history of the one lot that is ticked, and the
 * scan that confirms a label was stuck on (the inbox "Confirmar" lands here too).
 */
export function LotLabelExtras({ lots }: { lots: readonly Schemas["Lot"][] }) {
  const confirm = useLabelConfirm();
  const [only] = lots.length === 1 ? lots : [];
  return (
    <>
      {only && <LotPrintHistory lotId={only.id} />}
      <LabelConfirmScan model={confirm} />
    </>
  );
}
