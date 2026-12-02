import { TransferEventHistory } from "./TransferEventHistory";
import { TransferSourceLifecycle } from "./TransferSourceLifecycle";
import type { Transfer } from "./transfer-query";

/** Dispatch and reception events, plus field sources not tied to an event (the route is the subtitle). */
export function TransferHistory({ transfer }: { transfer: Transfer }) {
  return (
    <div className="flex flex-col gap-4 text-label">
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
    </div>
  );
}
