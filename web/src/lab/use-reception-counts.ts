import { useQuery } from "@tanstack/react-query";
import type { TableState } from "../data-table/table-types";
import { receptionCountOptions } from "./reception-query";
import { useReceptionScope } from "./use-reception-scope";

/**
 * Server totals for the "received" and "expected" view tabs, with the list's own filters (each a
 * one-row page). The expected total is read only with `reading.read`; a failed read shows no number.
 */
export function useReceptionCounts(state: TableState, canRead: boolean) {
  const scope = useReceptionScope();
  const received = useQuery(receptionCountOptions(scope, state, "received"));
  const expected = useQuery({
    ...receptionCountOptions(scope, state, "expected"),
    enabled: canRead && scope.identity.isSettled,
  });
  return {
    ...(received.data === undefined ? {} : { received: received.data }),
    ...(canRead && expected.data !== undefined ? { expected: expected.data } : {}),
  };
}
