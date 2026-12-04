import { useTranslation } from "react-i18next";
import { ScanField } from "../../scan/ScanField";
import { scannedCode } from "../../scan/scanned-code";
import type { TransferScannerProps } from "./TransferScanner";

/** The shared scan field: keyboard wedge, typing and the camera button all feed the same queue. */
export function TransferPhysicalCodeField({ model, isBlocked }: TransferScannerProps) {
  const { t } = useTranslation();
  return (
    <ScanField
      id="transfer-scan"
      inputRef={model.scanner}
      label={t("transfers.scan.label")}
      hint={t(model.isResolving ? "transfers.scan.loading" : "transfers.scan.hint")}
      value={model.scan}
      readOnly={isBlocked}
      onChange={model.setScan}
      onScan={(code) => {
        if (!isBlocked) model.add(scannedCode(code));
      }}
    />
  );
}
