import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { Disclosure } from "../../ui/Disclosure";
import { DiscrepancyManifest } from "./DiscrepancyManifest";
import { TransferSourceLifecycle } from "./TransferSourceLifecycle";
import { TransferObservations } from "./TransferObservations";
import { TransferReadings } from "./TransferReadings";
export function TransferEventHistory({
  event,
  lines,
}: {
  event: Schemas["TransferEvent"];
  lines: readonly Schemas["TransferLine"][];
}) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return (
    <Disclosure
      defaultOpen={event.kind === "receive"}
      title={`${t(`transfers.event.${event.kind}`)} · ${format(event.server_received_at)}`}
    >
      <DiscrepancyManifest manifest={event.manifest} lines={lines} />
      <TransferObservations
        observations={event.manifest.observations ?? []}
        lines={lines}
        who={event.created_by_name}
      />
      <TransferReadings readings={event.manifest.condition_readings ?? []} lines={lines} />
      <TransferSourceLifecycle source={event.source_lifecycle} />
    </Disclosure>
  );
}
