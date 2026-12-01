import { useTranslation } from "react-i18next";
import { transferLocation } from "./transfer-identities";
import { Fact, FactGrid } from "./Fact";
import { TransferEventHistory } from "./TransferEventHistory";
import { TransferSourceLifecycle } from "./TransferSourceLifecycle";
import type { Transfer } from "./transfer-query";
import styles from "../inventory.module.css";
export function TransferHistory({ transfer }: { transfer: Transfer }) {
  const { t } = useTranslation();
  return (
    <section className={styles.notes}>
      <FactGrid>
        <Fact label={t("transfers.field.origin")}>
          {transferLocation(transfer, "origin") ?? t("inventory.state.unconfigured")}
        </Fact>
        <Fact label={t("transfers.field.destination")}>
          {transferLocation(transfer, "destination") ?? t("inventory.state.unconfigured")}
        </Fact>
      </FactGrid>
      {transfer.source_lifecycles
        .filter(
          (source) =>
            !transfer.events.some(
              (event) => event.source_lifecycle?.source_event_id === source.source_event_id,
            ),
        )
        .map((source) => (
          <TransferSourceLifecycle key={source.source_event_id} source={source} />
        ))}
      {transfer.events.map((event) => (
        <TransferEventHistory key={event.id} event={event} lines={transfer.lines} />
      ))}
    </section>
  );
}
