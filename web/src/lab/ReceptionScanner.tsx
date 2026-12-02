import type { ReactNode } from "react";
import type { ReceptionActions } from "./use-reception-command";
import { useReceptionScanner } from "./use-reception-scanner";
import { ReceptionScanForm } from "./ReceptionScanForm";
import { ReceptionRecoveryNotice } from "./ReceptionRecoveryNotice";
import { ReceptionFeedback } from "./ReceptionFeedback";
import { ReceptionOrigin } from "./ReceptionOrigin";

interface ReceptionScannerProps {
  actions: ReceptionActions;
  /** Places the scan form (W34 puts it in the list toolbar row); the form alone when omitted. */
  toolbar?: (scanForm: ReactNode) => ReactNode;
}

/** Keep the field mounted and editable; typed next codes survive an in-flight result. */
export function ReceptionScanner({ actions, toolbar }: ReceptionScannerProps) {
  const scanner = useReceptionScanner(actions);
  const form = <ReceptionScanForm actions={actions} scanner={scanner} />;
  return (
    <>
      {toolbar ? toolbar(form) : form}
      <ReceptionFeedback result={actions.result} code={actions.result?.subject} />
      <ReceptionOrigin result={actions.result} />
      {actions.isReviewRequired && (
        <ReceptionRecoveryNotice actions={actions} onReview={scanner.review} />
      )}
    </>
  );
}
