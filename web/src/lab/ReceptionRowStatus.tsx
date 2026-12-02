import { StatusBadge } from "@/components/kit/StatusBadge";
import type { ReceptionRow } from "./reception-query";

export function ReceptionRowStatus({ row }: { row: ReceptionRow }) {
  const state = row.discrepancy?.configuration_pending ? "configuration_pending" : row.status;
  return <StatusBadge domain="bagReception" state={state} />;
}
