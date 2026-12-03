import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import { RecordPage } from "../../components/kit/RecordPage";
import { Section } from "../../components/kit/Section";
import { buttonVariants } from "../../ui/button-variants";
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

/** The work surface follows the state: dispatch a prepared shipment, receive a dispatched one (W13). */
function TransferAction(props: TransferRecordProps & { action: "dispatch" | "receive" | null }) {
  const { t } = useTranslation();
  if (props.action === null) return null;
  return (
    <Section title={t(`transfers.action.${props.action}`)}>
      {props.action === "dispatch" ? (
        <TransferDispatch {...props} />
      ) : (
        <TransferReception {...props} />
      )}
    </Section>
  );
}

type Line = Transfer["lines"][number];

function TransferItems({ transfer }: { transfer: Transfer }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  return (
    <Section title={t("transfers.record.items")} inset="flush">
      <CardTable<Line>
        label={t("transfers.record.items")}
        rows={transfer.lines}
        rowKey={(line) => line.id}
        columns={[
          {
            id: "lot",
            header: t("transfers.record.lot"),
            cell: (line) => manifestLineLabel(line, t),
          },
          {
            id: "quantity",
            header: t("transfers.record.quantity"),
            align: "end",
            cell: (line) => formatInventoryQuantity(line.quantity, language),
          },
        ]}
      />
    </Section>
  );
}

/** The shipment's differences: the list filtered to this shipment, never the whole list. */
function DifferenceLink({ transfer }: { transfer: Transfer }) {
  const { t } = useTranslation();
  const canRead = useCan()("discrepancy.read");
  if (transfer.state !== "discrepancy" || !canRead) return null;
  return (
    <Link
      to="/inventory/discrepancies"
      search={{ transfer: transfer.id }}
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

/** W12 transfer record on the kit record template; the W13 reception is its work surface. */
export function TransferRecord(props: TransferRecordProps) {
  const can = useCan();
  const { transfer } = props;
  const { t } = useTranslation();
  const unknown = t("inventory.state.unconfigured");
  const action = transfer.lifecycle === "active" ? stepOf(transfer.state, can) : null;
  return (
    <RecordPage
      kind={t("discovery.typeOne.transfer")}
      code={transfer.code}
      status={<TransferStates state={transfer.state} lifecycle={transfer.lifecycle} />}
      subtitle={t("transfers.record.route", {
        origin: transferLocation(transfer, "origin") ?? unknown,
        destination: transferLocation(transfer, "destination") ?? unknown,
      })}
      actions={<DifferenceLink transfer={transfer} />}
      history={
        <Section title={t("transfers.history.title")}>
          <TransferHistory transfer={transfer} />
        </Section>
      }
    >
      <TransferSteps state={transfer.state} />
      <TransferAction {...props} action={action} />
      <TransferItems transfer={transfer} />
    </RecordPage>
  );
}
