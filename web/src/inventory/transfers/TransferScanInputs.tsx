import { TransferPhysicalCodeField } from "./TransferPhysicalCodeField";
import { useTranslation } from "react-i18next";
import { TextField } from "../../forms/TextField";
import type { TransferScannerProps } from "./TransferScanner";
export function TransferScanInputs({ model, isBlocked }: TransferScannerProps) {
  const { t } = useTranslation();
  return (
    <>
      <TransferPhysicalCodeField model={model} isBlocked={isBlocked} />
      <TextField
        id="transfer-quantity"
        name="quantity"
        label={t("transfers.scan.quantity")}
        inputMode="decimal"
        value={model.quantity}
        onChange={model.changeQuantity}
        readOnly={isBlocked}
      />
    </>
  );
}
