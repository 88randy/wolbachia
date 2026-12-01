import { useTranslation } from "react-i18next";
import { TextField } from "../../forms/TextField";
import { quantityText } from "./transfer-quantities";
import { receivedUnits } from "./transfer-reception";
import type { ReceptionLineProps } from "./ReceptionLine";
export function ReceptionQuantity({ line, model, isBlocked, transfer }: ReceptionLineProps) {
  const { t } = useTranslation();
  return (
    <TextField
      id={`received-${line.id}`}
      label={t("transfers.receive.received")}
      inputMode="decimal"
      value={quantityText(receivedUnits(model.draft, line.id))}
      disabled={isBlocked}
      onChange={(event) => {
        if (transfer) model.setReceived(transfer, line.id, event.target.value);
      }}
    />
  );
}
