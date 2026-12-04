import { useTranslation } from "react-i18next";
import { InlineNotice } from "../../ui/InlineNotice";
import { hasStockFailure } from "./assignment-stock-failure";
import type { AssignmentStockFailure } from "./assignment-stock-failure";
import type { DeliveredLine } from "./delivery-compare";

/** The stock failure stays on its affected line while the selected identity is retained. */
export function AssignmentStockNotice(props: {
  line: DeliveredLine;
  failure: AssignmentStockFailure | undefined;
}) {
  const { t } = useTranslation();
  if (!hasStockFailure(props.failure, props.line)) return null;
  return (
    <div role="alert">
      <InlineNotice tone="critical">
        {props.line.pieceId
          ? t("allocation.command.stockPieceUnavailable", {
              piece: props.failure?.pieceCode ?? props.line.pieceCode ?? "",
              lot: props.line.lotCode || props.line.lotId,
            })
          : t("allocation.command.stockLotUnavailable", {
              lot: props.line.lotCode || props.line.lotId,
            })}
      </InlineNotice>
    </div>
  );
}
