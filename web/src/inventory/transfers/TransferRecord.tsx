import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Card } from "../../ui/Card";
import { buttonVariants } from "../../ui/button-variants";
import { DetailPage } from "../../components/templates/DetailPage";
import { DetailSection } from "../../components/templates/DetailSection";
import { useCan } from "../../session/use-can";
import { useLanguage } from "../../i18n/use-language";
import { formatInventoryQuantity } from "../format-inventory-quantity";
import { transferLocation, manifestLineLabel } from "./transfer-identities";
import { TransferStates } from "./TransferStates";
import { TransferHistory } from "./TransferHistory";
import { TransferDispatch } from "./TransferDispatch";
import { TransferReception } from "./TransferReception";
import { TransferSteps } from "./TransferSteps";
import type { Transfer, TransferScope } from "./transfer-query";
import type { TransferMemory } from "./use-transfer-write";
export interface TransferRecordProps {
  scope: TransferScope;
  transfer: Transfer;
  memory: TransferMemory;
}
function TransferAction(props: TransferRecordProps & { action: "dispatch" | "receive" | null }) {
  const { t } = useTranslation();
  if (props.action === "dispatch")
    return (
      <Card title={t("transfers.action.dispatch")}>
        <TransferDispatch {...props} />
      </Card>
    );
  if (props.action === "receive")
    return (
      <Card title={t("transfers.action.receive")}>
        <TransferReception {...props} />
      </Card>
    );
  return null;
}
function TransferItems({ transfer }: { transfer: Transfer }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  return (
    <DetailSection title={t("transfers.record.items")}>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="text-left text-xs font-semibold text-ink-2">
            <th className="py-2 pr-4">{t("transfers.record.lot")}</th>
            <th className="py-2 text-right">{t("transfers.record.quantity")}</th>
          </tr>
        </thead>
        <tbody>
          {transfer.lines.map((line) => (
            <tr key={line.id} className="border-t border-line">
              <td className="py-2 pr-4">{manifestLineLabel(line, t)}</td>
              <td className="py-2 text-right tabular-nums">
                {formatInventoryQuantity(line.quantity, language)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </DetailSection>
  );
}
/** The shipment's differences: the list filtered to this shipment, never the whole list. */
function DifferenceLink({ transferId }: { transferId: string }) {
  const { t } = useTranslation();
  return (
    <Link
      to="/inventory/discrepancies"
      search={{ transfer: transferId }}
      className={buttonVariants({ variant: "primary" })}
    >
      {t("transfers.record.seeDifference")}
    </Link>
  );
}
/** The step to show follows the shipment's state; a stale command never keeps an old step open. */
function stepOf(
  state: Transfer["state"],
  can: (code: string) => boolean,
): "dispatch" | "receive" | null {
  const step = state === "prepared" ? "dispatch" : state === "dispatched" ? "receive" : null;
  return step !== null && can(`transfer.${step}`) ? step : null;
}
export function TransferRecord(props: TransferRecordProps) {
  const can = useCan();
  const { transfer } = props;
  const { t } = useTranslation();
  const unknown = t("inventory.state.unconfigured");
  const action = transfer.lifecycle === "active" ? stepOf(transfer.state, can) : null;
  return (
    <DetailPage
      title={transfer.code}
      status={<TransferStates state={transfer.state} lifecycle={transfer.lifecycle} />}
      subtitle={t("transfers.record.route", {
        origin: transferLocation(transfer, "origin") ?? unknown,
        destination: transferLocation(transfer, "destination") ?? unknown,
      })}
      back={{ label: t("inventory.action.back"), link: { to: "/inventory/transfers" } }}
      actions={
        transfer.state === "discrepancy" && can("discrepancy.read") ? (
          <DifferenceLink transferId={transfer.id} />
        ) : undefined
      }
    >
      <TransferSteps state={transfer.state} />
      <TransferAction {...props} action={action} />
      <TransferItems transfer={transfer} />
      <Card title={t("transfers.history.title")}>
        <TransferHistory transfer={transfer} />
      </Card>
    </DetailPage>
  );
}
