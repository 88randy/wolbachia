import { useTranslation } from "react-i18next";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { ErrorState } from "../../ui/ErrorState";
import { InlineNotice } from "../../ui/InlineNotice";
import { usePiecePicker } from "./use-piece-picker";
import { PieceFilters } from "./PieceFilters";
import { PieceOptions } from "./PieceOptions";

export interface PiecePickerProps {
  lotId: string;
  locationId: string;
  value: string;
  /** Human code of the current `value`, when known (a saved line). */
  valueLabel?: string;
  onChange: (pieceId: string, unitVersionId: string, pieceCode: string) => void;
}

/** A paged stock picker searched by piece-code prefix. Selection survives paging and conflicts. */
export function PiecePicker(props: PiecePickerProps) {
  const { t } = useTranslation();
  const picker = usePiecePicker(props.lotId, props.locationId);
  const { stock } = picker;
  if (!props.locationId)
    return <InlineNotice tone="info">{t("allocation.piece.chooseLocation")}</InlineNotice>;
  const error = {
    message: t("allocation.piece.failed"),
    onRetry: () => {
      void stock.refetch();
    },
  };
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PieceFilters picker={picker} />
      <p className="m-0 text-xs text-ink-2">{t("allocation.piece.stockHint")}</p>
      {stock.isPending ? (
        <CardSkeleton />
      ) : stock.isError ? (
        <ErrorState {...error} />
      ) : (
        <PieceOptions picker={picker} selection={props} />
      )}
    </div>
  );
}
