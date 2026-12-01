import type { KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { TextField } from "../../forms/TextField";
import type { TransferScannerProps } from "./TransferScanner";
const IDENTIFIER_INPUT = {
  name: "physical_code",
  autoComplete: "off",
  autoCorrect: "off",
  autoCapitalize: "none",
  spellCheck: false,
  maxLength: 200,
};
function scanOnEnter(event: KeyboardEvent<HTMLInputElement>, props: TransferScannerProps) {
  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
  event.preventDefault();
  if (!props.isBlocked) props.model.add(event.currentTarget.value);
}
export function TransferPhysicalCodeField(props: TransferScannerProps) {
  const { t } = useTranslation();
  const { model, isBlocked } = props;
  return (
    <TextField
      {...IDENTIFIER_INPUT}
      id="transfer-scan"
      ref={model.scanner}
      label={t("transfers.scan.label")}
      hint={t(model.isResolving ? "transfers.scan.loading" : "transfers.scan.hint")}
      value={model.scan}
      disabled={model.isResolving}
      readOnly={isBlocked}
      onChange={(event) => {
        model.setScan(event.target.value);
      }}
      onKeyDown={(event) => {
        scanOnEnter(event, props);
      }}
    />
  );
}
