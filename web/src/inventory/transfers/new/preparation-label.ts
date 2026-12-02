import { unitLabel } from "../../unit-label";
import type { StockChoice } from "./transfer-draft";
import type { TFunction } from "i18next";

/** Retained labels only; internal choice keys and UUIDs never become operator-facing copy. */
export function preparationLabel(choice: StockChoice, t: TFunction): string {
  const piece =
    choice.piece_code ??
    (choice.piece_ordinal
      ? t("transfers.scan.pieceOrdinal", { number: choice.piece_ordinal })
      : null);
  return [choice.supply_label, choice.lot_code, piece, choice.unit && unitLabel(t, choice.unit)]
    .filter(Boolean)
    .join(" · ");
}
