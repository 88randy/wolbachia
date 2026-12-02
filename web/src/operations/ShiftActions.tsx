import type { ShiftDetail } from "./shift-validation";
import { ShiftDecisionDialog } from "./ShiftDecisionDialog";

interface Props {
  shift: ShiftDetail;
  isReady: boolean;
  readSequence: number;
}

/** The two decisions of W29 in the record header: observe (secondary), approve (primary). */
export function ShiftActions({ shift, isReady, readSequence }: Props) {
  return (
    <>
      <ShiftDecisionDialog
        shift={shift}
        kind="observe"
        isReady={isReady}
        readSequence={readSequence}
      />
      <ShiftDecisionDialog
        shift={shift}
        kind="approve"
        isReady={isReady}
        readSequence={readSequence}
      />
    </>
  );
}
