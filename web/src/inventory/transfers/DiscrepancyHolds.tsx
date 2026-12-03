import { FactList } from "../../components/kit/FactList";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { useLocationNames } from "../use-location-names";
import { EmptyValue } from "../../ui/EmptyValue";
import type { Discrepancy } from "./discrepancy-query";

/** The stock each location holds for this discrepancy, with the hold's state as a badge. */
export function DiscrepancyHolds({ record }: { record: Discrepancy }) {
  const nameOf = useLocationNames();
  return (
    <FactList
      facts={record.holds.map((hold) => ({
        id: hold.id,
        label: nameOf(hold.location_id) ?? <EmptyValue />,
        value: (
          <StatusBadge domain="transferHold" state={hold.resolution_id ? "released" : "active"} />
        ),
      }))}
    />
  );
}
