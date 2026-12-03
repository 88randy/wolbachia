import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import type { useTransferReception } from "./use-transfer-reception";
import styles from "../inventory.module.css";
import { TransferScanInputs } from "./TransferScanInputs";
import { TransferScanChoices } from "./TransferScanChoices";
import { InlineNotice } from "../../ui/InlineNotice";
export interface TransferScannerProps {
  model: ReturnType<typeof useTransferReception>;
  isBlocked: boolean;
}
/** One row: code, quantity and the action on the control line (the hint wraps under the code). */
function ScanRow({ model, isBlocked }: TransferScannerProps) {
  const { t } = useTranslation();
  return (
    <div className="@container">
      <div className="grid min-w-0 items-start gap-3 @xl:grid-cols-[minmax(0,1fr)_8rem_auto]">
        <TransferScanInputs model={model} isBlocked={isBlocked} />
        <Button type="submit" disabled={isBlocked} className="@xl:mt-5">
          {t(model.isResolving ? "transfers.scan.loading" : "transfers.scan.add")}
        </Button>
      </div>
    </div>
  );
}
export function TransferScanner({ model, isBlocked }: TransferScannerProps) {
  const { t } = useTranslation();
  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (!isBlocked) model.add();
      }}
    >
      <ScanRow model={model} isBlocked={isBlocked} />
      <TransferScanChoices model={model} isBlocked={isBlocked} />
      {model.failure && <InlineNotice tone="warning">{t(model.failure.key)}</InlineNotice>}
      <p role="status" aria-live="polite" className="m-0 text-caption text-ink-2">
        {t(
          model.isResolving
            ? "transfers.scan.loading"
            : `transfers.scan.${model.notice as "ready"}`,
        )}
      </p>
    </form>
  );
}
