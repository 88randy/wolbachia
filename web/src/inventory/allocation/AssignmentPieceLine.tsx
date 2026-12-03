import { useTranslation } from "react-i18next";
import { PiecePicker } from "./PiecePicker";
import { AssignmentPieceActions } from "./AssignmentPieceActions";
import { AssignmentStockNotice } from "./AssignmentStockNotice";
import type { AssignmentStockFailure } from "./assignment-stock-failure";
import type { DeliveredLine } from "./delivery-compare";
import type { AssignmentDraft } from "./use-assignment-draft";
interface Props {
  line: DeliveredLine;
  draft: AssignmentDraft;
  stockFailure: AssignmentStockFailure | undefined;
}
/** One identified piece per immutable assignment line. */
export function AssignmentPieceLine({ line, draft, stockFailure }: Props) {
  const { t } = useTranslation();
  const selection = {
    lotId: line.lotId,
    locationId: draft.originId,
    value: line.pieceId ?? "",
    valueLabel: line.pieceCode ?? "",
    onChange: (pieceId: string, unit: string, pieceCode: string) => {
      draft.setPiece(line.key, { pieceId, supplyVersionId: unit, pieceCode });
    },
  };
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-sm font-semibold text-ink">{line.lotCode}</span>
        <span className="font-mono text-sm tabular-nums">{t("allocation.piece.one")}</span>
      </div>
      <PiecePicker key={`${line.lotId}:${draft.originId}`} {...selection} />
      <AssignmentStockNotice line={line} failure={stockFailure} />
      <AssignmentPieceActions line={line} draft={draft} />
    </div>
  );
}
