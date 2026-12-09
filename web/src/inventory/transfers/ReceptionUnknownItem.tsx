import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { ReceptionUnknownCorrect } from "./ReceptionUnknownCorrect";
import { ReceptionUnknownHead } from "./ReceptionUnknownHead";
import { ReceptionUnknownNote } from "./ReceptionUnknownNote";
import { TransferEvidence } from "./TransferEvidence";
import type { TransferScope } from "./transfer-query";
import type { useTransferReception } from "./use-transfer-reception";

interface ItemProps {
  scan: Schemas["UnidentifiedExtraRequest"];
  lines: readonly Schemas["TransferLine"][];
  scope: TransferScope;
  model: ReturnType<typeof useTransferReception>;
  isBlocked: boolean;
}

/** One unknown label: corrected by scanning the right one, or kept as an observation with a note. */
export function ReceptionUnknownItem({ scan, lines, scope, model, isBlocked }: ItemProps) {
  const { t } = useTranslation();
  const replacedBy = lines.find((line) => line.id === scan.replaced_by_line_id);
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-4">
      <ReceptionUnknownHead scan={scan} replacedBy={replacedBy} />
      <ReceptionUnknownNote
        value={scan.note ?? ""}
        isRequired={!replacedBy}
        isDisabled={isBlocked}
        onChange={(note) => {
          model.noteUnknown(scan.scan_id, note);
        }}
      />
      <TransferEvidence
        scope={scope}
        label={t("transfers.unknown.photo", { code: scan.unidentified_code })}
        isBlocked={isBlocked}
        onVerified={(id) => {
          model.photoUnknown(scan.scan_id, id);
        }}
      />
      {!replacedBy && (
        <ReceptionUnknownCorrect scanId={scan.scan_id} model={model} isBlocked={isBlocked} />
      )}
    </li>
  );
}
