import { useTranslation } from "react-i18next";
import { TransferScanner } from "./TransferScanner";
import { ReceptionLine } from "./ReceptionLine";
import { ReceptionUnknown } from "./ReceptionUnknown";
import { ReceptionConditions } from "./ReceptionConditions";
import { useTransferReception } from "./use-transfer-reception";
import type { TransferRecordProps } from "./TransferRecord";
import { useReceptionControls } from "./use-reception-controls";
import { TransferReceiptFooter } from "./TransferReceiptFooter";

/** Receive observations line by line, by physical scan or explicit manual quantities. */
export function TransferReception(props: TransferRecordProps) {
  const { t } = useTranslation();
  const model = useTransferReception(props);
  const controls = useReceptionControls(props.transfer, model);
  return (
    <section className="flex min-w-0 flex-col gap-5">
      <p className="m-0 text-sm text-ink-2">{t("transfers.receive.intro")}</p>
      <TransferScanner model={model} isBlocked={controls.isScanInputBlocked} />
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {props.transfer.lines.map((line) => (
          <ReceptionLine
            key={line.id}
            line={line}
            scope={props.scope}
            model={model}
            transfer={props.transfer}
            isBlocked={controls.isScanBlocked}
          />
        ))}
      </ul>
      <ReceptionUnknown {...props} model={model} isBlocked={controls.isLocked} />
      <ReceptionConditions model={model} isBlocked={controls.isLocked} />
      <TransferReceiptFooter record={props} model={model} controls={controls} />
    </section>
  );
}
