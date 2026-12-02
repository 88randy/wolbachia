import { unitLabel } from "../unit-label";
import type { TFunction } from "i18next";
import type { Schemas } from "@wolbachia/api-client";

export function transferLocation(
  transfer: Schemas["Transfer"],
  endpoint: "origin" | "destination",
) {
  const line = transfer.lines[0];
  return endpoint === "origin" ? line?.origin_name : line?.destination_name;
}
/** Exact unit and human piece identity stay aligned with the retained expected line. */
export function manifestLineLabel(
  line: Pick<
    Schemas["TransferLine"],
    "piece_code" | "piece_ordinal" | "lot_code" | "supply_label" | "unit"
  >,
  t: TFunction,
): string {
  const piece =
    line.piece_code ??
    (line.piece_ordinal ? t("transfers.scan.pieceOrdinal", { number: line.piece_ordinal }) : null);
  return [line.supply_label, line.lot_code, piece, line.unit && unitLabel(t, line.unit)]
    .filter(Boolean)
    .join(" · ");
}
