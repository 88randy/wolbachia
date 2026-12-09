import { ApiError } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import { InlineNotice } from "../../ui/InlineNotice";
import { TransferFailureActions } from "./TransferFailureActions";
import { TransferBlockers } from "./TransferBlockers";
import { ErrorState } from "../../ui/ErrorState";
import type { useTransferWrite } from "./use-transfer-write";
/** Reception codes the person can act on (the API sends the code, the text lives here). */
const SPECIFIC: Readonly<Record<string, MessageKey>> = {
  transfer_scan_conflict: "transfers.writeCode.scanConflict",
  transfer_evidence_required: "transfers.writeCode.evidenceRequired",
  condition_slot_missing: "transfers.writeCode.slotMissing",
};
export function TransferWriteError({
  write,
  waiting,
  onRetry,
}: {
  write: ReturnType<typeof useTransferWrite>;
  waiting: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const failure = write.failure;
  const code = failure instanceof ApiError ? failure.code : "network_error";
  const specific = SPECIFIC[code];
  return (
    <div>
      <InlineNotice tone="warning">{t("transfers.write.retained")}</InlineNotice>
      {specific && <InlineNotice tone="warning">{t(specific)}</InlineNotice>}
      <ErrorState
        code={code}
        onRetry={waiting ? () => undefined : onRetry}
        message={t("transfers.write.failed")}
      />
      <TransferBlockers error={failure} />
      <TransferFailureActions write={write} waiting={waiting} />
    </div>
  );
}
