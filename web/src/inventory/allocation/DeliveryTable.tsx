import { AlertTriangle, Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { MessageKey } from "@wolbachia/i18n";
import type { Schemas } from "@wolbachia/api-client";
import { useLanguage } from "../../i18n/use-language";
import { formatInventoryQuantity } from "../format-inventory-quantity";
import { NO_NAME } from "../../lookups/use-reference-names";
import type { DeliveryRow, DeliveredLine } from "./delivery-compare";
import styles from "../inventory.module.css";
import { ScrollRegion } from "../../ui/ScrollRegion";

const STATE_KEYS: Record<DeliveryRow["state"], MessageKey> = {
  complete: "allocation.assignment.stateComplete",
  short: "allocation.assignment.stateShort",
  over: "allocation.assignment.stateOver",
  unsuggested: "allocation.assignment.stateUnsuggested",
  invalid: "allocation.assignment.stateInvalid",
};
type Lots = readonly Schemas["Lot"][] | undefined;
interface DeliveryTableProps {
  rows: readonly DeliveryRow[];
  lots: Lots;
  lines: readonly DeliveredLine[];
}

function materialLabel(lots: Lots, supplyVersionId: string, lines: readonly DeliveredLine[]) {
  const lotId = lines.find((line) => line.supplyVersionId === supplyVersionId)?.lotId;
  const lot = lots?.find((item) => item.id === lotId || item.supply_version_id === supplyVersionId);
  return lot?.supply_version.label ?? NO_NAME;
}

function DeliveryLine({
  row,
  lots,
  lines,
}: {
  row: DeliveryRow;
  lots: Lots;
  lines: readonly DeliveredLine[];
}) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const format = (value: string) => formatInventoryQuantity(value, language);
  const Icon = row.state === "complete" ? Check : AlertTriangle;
  return (
    <tr>
      <th scope="row">{materialLabel(lots, row.supplyVersionId, lines)}</th>
      <td className={styles.number}>{row.suggested === null ? "—" : format(row.suggested)}</td>
      <td className={styles.number}>{format(row.delivered || "0")}</td>
      <td className={styles.nowrap}>
        <Icon aria-hidden="true" size={14} /> {t(STATE_KEYS[row.state], { count: format(row.gap) })}
      </td>
    </tr>
  );
}

/** Suggested vs delivered per material; each state has an icon and text, never color alone. */
export function DeliveryTable({ rows, lots, lines }: DeliveryTableProps) {
  const { t } = useTranslation();
  return (
    <ScrollRegion className={styles.scrollX} label={t("allocation.assignment.deliveryCaption")}>
      <table className={styles.matrix}>
        <caption>{t("allocation.assignment.deliveryCaption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("allocation.reconciliation.supply")}</th>
            <th scope="col">{t("allocation.assignment.suggested")}</th>
            <th scope="col">{t("allocation.assignment.delivered")}</th>
            <th scope="col">{t("allocation.assignment.state")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <DeliveryLine key={row.supplyVersionId} row={row} lots={lots} lines={lines} />
          ))}
        </tbody>
      </table>
    </ScrollRegion>
  );
}
