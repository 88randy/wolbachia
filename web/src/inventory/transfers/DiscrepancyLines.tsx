import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import type { Discrepancy } from "./discrepancy-query";
import { discrepancyKindKeys } from "./discrepancy-labels";
import { useQuantityText } from "../use-quantity-text";

export function DiscrepancyLines({ record }: { record: Discrepancy }) {
  const { t } = useTranslation();
  const quantityText = useQuantityText();
  return (
    <FactList
      facts={record.lines.map((line) => ({
        id: line.id,
        label: t(discrepancyKindKeys[line.kind]),
        value: quantityText(line.quantity),
      }))}
    />
  );
}
