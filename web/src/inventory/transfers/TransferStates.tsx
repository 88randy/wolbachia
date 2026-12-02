import { Cluster } from "@/components/kit/Cluster";
import { StatusBadge } from "@/components/kit/StatusBadge";
import type { Transfer } from "./transfer-query";

/** The transfer state, plus its source lifecycle when it is not the effective one. */
export function TransferStates({
  state,
  lifecycle,
}: {
  state: Transfer["state"];
  lifecycle?: Transfer["lifecycle"];
}) {
  return (
    <Cluster>
      <StatusBadge domain="transfer" state={state} />
      {lifecycle && lifecycle !== "active" && (
        <StatusBadge domain="sourceLifecycle" state={lifecycle} />
      )}
    </Cluster>
  );
}
