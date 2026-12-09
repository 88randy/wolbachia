import { useTranslation } from "react-i18next";
import { ReceptionUnknownItem } from "./ReceptionUnknownItem";
import { unknownScans } from "./transfer-reception";
import type { TransferRecordProps } from "./TransferRecord";
import type { useTransferReception } from "./use-transfer-reception";

/** Labels that matched nothing in the manifest: each is corrected or kept as an observation. */
export function ReceptionUnknown(
  props: TransferRecordProps & {
    model: ReturnType<typeof useTransferReception>;
    isBlocked: boolean;
  },
) {
  const { t } = useTranslation();
  const scans = unknownScans(props.model.draft);
  if (scans.length === 0) return null;
  return (
    <section aria-labelledby="reception-unknown" className="flex min-w-0 flex-col gap-3">
      <h3 id="reception-unknown" className="m-0 text-sm font-semibold text-ink">
        {t("transfers.unknown.title")}
      </h3>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {scans.map((scan) => (
          <ReceptionUnknownItem
            key={scan.scan_id}
            scan={scan}
            lines={props.transfer.lines}
            scope={props.scope}
            model={props.model}
            isBlocked={props.isBlocked}
          />
        ))}
      </ul>
    </section>
  );
}
