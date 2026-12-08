import type { Schemas } from "@wolbachia/api-client";
import { useState } from "react";
import { lotLabel } from "../../labels/label-records";
import { LabelPrintPanel } from "../../labels/LabelPrintPanel";
import type { LabelFormat } from "../../labels/label-formats";
import { useLabelText } from "../../labels/use-label-text";
import { PrintStatus } from "./PrintStatus";
import { ReprintDialog } from "./ReprintDialog";
import { isReprint, useLotLabelPrint } from "./use-lot-label-print";
import type { LotLabelRequest } from "./label-server";
import type { ReprintChoice } from "./use-reprint-reason";

type Options = { copies: number; format: LabelFormat };
const paperOf = (format: LabelFormat): LotLabelRequest["paper"] =>
  format === "letter3x10" ? "letter" : "label";

/** Print now, or ask for the reprint reason first when a ticked lot already has a label. */
function useLotPrintFlow(lots: readonly Schemas["Lot"][]) {
  const printer = useLotLabelPrint();
  const [asked, setAsked] = useState<Options | undefined>();
  const reprints = lots.filter(isReprint);
  const run = (options: Options, reason?: ReprintChoice) => {
    void printer.print({ lots, copies: options.copies, paper: paperOf(options.format), reason });
  };
  return {
    printer,
    asked,
    reprintCodes: reprints.map((lot) => lot.code),
    start: (options: Options) => {
      if (reprints.length > 0) setAsked(options);
      else run(options);
    },
    cancel: () => {
      setAsked(undefined);
    },
    confirm: (choice: ReprintChoice) => {
      setAsked(undefined);
      if (asked) run(asked, choice);
    },
  };
}

/**
 * The W19 print panel for lots: the same preview, but the print goes through the server so it is
 * recorded (and becomes "printed"). Lots that already have a label ask for a reprint reason first.
 */
export function LotPrintPanel({ lots }: { lots: readonly Schemas["Lot"][] }) {
  const text = useLabelText();
  const flow = useLotPrintFlow(lots);
  return (
    <>
      <LabelPrintPanel
        records={lots.map((lot) => lotLabel(lot, text))}
        serverPrint={{
          isBusy: flow.printer.state.status === "busy",
          status: <PrintStatus state={flow.printer.state} />,
          onPrint: flow.start,
        }}
      />
      {flow.asked && (
        <ReprintDialog codes={flow.reprintCodes} onCancel={flow.cancel} onConfirm={flow.confirm} />
      )}
    </>
  );
}
